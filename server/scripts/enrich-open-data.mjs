import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const serverDir = path.resolve(scriptDir, '..');
const inputPath = path.join(serverDir, process.env.INPUT_DB || 'db.seed.json');
const outputPath = path.join(serverDir, process.env.OUTPUT_DB || 'db.enriched.json');
const reportPath = path.join(serverDir, process.env.REPORT_FILE || 'enrichment-report.json');

const requestedCityIds = new Set(
  [process.env.TARGET_CITY_ID, ...(process.env.TARGET_CITY_IDS || '').split(',')]
    .map((value) => String(value || '').trim())
    .filter(Boolean)
);
const targetOffset = Number.parseInt(process.env.TARGET_OFFSET || '0', 10);
const targetLimit = Number.parseInt(process.env.TARGET_LIMIT || '5', 10);
const onlyMissing = process.env.ONLY_MISSING !== 'false';
const spotLimit = Number.parseInt(process.env.SPOT_LIMIT || '16', 10);
const hotelLimit = Number.parseInt(process.env.HOTEL_LIMIT || '12', 10);
const restaurantLimit = Number.parseInt(process.env.RESTAURANT_LIMIT || '18', 10);
const requestDelayMs = Math.max(1200, Number.parseInt(process.env.REQUEST_DELAY_MS || '1500', 10));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const unique = (values) => [...new Set(values.filter(Boolean))];
const safeText = (value) => String(value || '').replace(/\s+/g, ' ').trim();

const haversineKm = (lat1, lon1, lat2, lon2) => {
  const rad = (value) => value * Math.PI / 180;
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const getCoordinates = (element) => ({
  latitude: Number(element.lat ?? element.center?.lat),
  longitude: Number(element.lon ?? element.center?.lon),
});

const getName = (tags = {}) => safeText(tags['name:zh'] || tags.name || tags['name:en']);

const getAddress = (tags, cityName) => {
  if (tags['addr:full']) return safeText(tags['addr:full']);
  const parts = [
    tags['addr:city'], tags['addr:district'], tags['addr:suburb'],
    tags['addr:street'], tags['addr:housenumber'],
  ];
  const address = unique(parts.map(safeText)).join('');
  return address || `${cityName}市区（详细地址请出行前确认）`;
};

const overpassQuery = (latitude, longitude) => `
[out:json][timeout:22];
(
  nw(around:25000,${latitude},${longitude})["tourism"~"attraction|museum|viewpoint|theme_park|zoo|aquarium"]["name"];
  nw(around:25000,${latitude},${longitude})["historic"]["name"];
);
out center 60;
(
  nw(around:12000,${latitude},${longitude})["tourism"~"hotel|hostel|guest_house|motel"]["name"];
);
out center 40;
(
  nw(around:12000,${latitude},${longitude})["amenity"="restaurant"]["name"];
);
out center 60;
`;

const fetchOverpass = async (latitude, longitude) => {
  const body = new URLSearchParams({ data: overpassQuery(latitude, longitude) });
  const endpoints = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
  ];
  let lastError;
  for (const endpoint of endpoints) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 32_000);
      const response = await fetch(endpoint, {
        method: 'POST', body,
        headers: { 'User-Agent': 'TravelGuideAppDataEnricher/1.0 (open-data import)' },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!response.ok) throw new Error(`${endpoint} returned ${response.status}`);
      return await response.json();
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
};

const isSpot = (tags) =>
  /attraction|museum|viewpoint|theme_park|zoo|aquarium/.test(tags.tourism || '') || Boolean(tags.historic);
const isHotel = (tags) => /hotel|hostel|guest_house|motel/.test(tags.tourism || '');
const isRestaurant = (tags) => tags.amenity === 'restaurant';

const qualityScore = (element, category, cityLat, cityLon) => {
  const tags = element.tags || {};
  const { latitude, longitude } = getCoordinates(element);
  let score = 0;
  if (tags.wikidata) score += 14;
  if (tags.wikipedia) score += 10;
  if (tags.image || tags.wikimedia_commons) score += 8;
  if (tags.opening_hours) score += 3;
  if (tags.website || tags['contact:website']) score += 2;
  if (tags.description || tags['description:zh']) score += 2;
  if (tags['addr:street'] || tags['addr:full']) score += 2;
  if (category === 'spot' && tags.tourism === 'attraction') score += 3;
  if (category === 'restaurant' && tags.cuisine) score += 4;
  if (category === 'hotel' && (tags.stars || tags.brand)) score += 3;
  if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
    score -= Math.min(15, haversineKm(cityLat, cityLon, latitude, longitude) / 5);
  }
  return score;
};

const selectElements = (elements, predicate, limit, cityLat, cityLon, category) => {
  const byName = new Map();
  for (const element of elements) {
    const tags = element.tags || {};
    if (!predicate(tags)) continue;
    const name = getName(tags);
    const coords = getCoordinates(element);
    if (!name || !Number.isFinite(coords.latitude) || !Number.isFinite(coords.longitude)) continue;
    const key = tags.wikidata
      ? `wikidata:${tags.wikidata}`
      : name.normalize('NFKC').replace(/\s+/g, '').toLocaleLowerCase('zh-CN');
    const current = byName.get(key);
    if (!current || qualityScore(element, category, cityLat, cityLon) > qualityScore(current, category, cityLat, cityLon)) {
      byName.set(key, element);
    }
  }
  return [...byName.values()]
    .sort((a, b) => qualityScore(b, category, cityLat, cityLon) - qualityScore(a, category, cityLat, cityLon))
    .slice(0, limit);
};

const fetchWikidata = async (ids) => {
  const output = new Map();
  for (let index = 0; index < ids.length; index += 40) {
    const batch = ids.slice(index, index + 40);
    const url = new URL('https://www.wikidata.org/w/api.php');
    url.search = new URLSearchParams({
      action: 'wbgetentities', ids: batch.join('|'), props: 'labels|claims|descriptions',
      languages: 'zh|en', format: 'json', origin: '*',
    });
    const response = await fetch(url, { headers: { 'User-Agent': 'TravelGuideAppDataEnricher/1.0' } });
    if (!response.ok) throw new Error(`Wikidata returned ${response.status}`);
    const data = await response.json();
    for (const [id, entity] of Object.entries(data.entities || {})) {
      const image = entity.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
      const label = entity.labels?.zh?.value || entity.labels?.en?.value;
      const description = entity.descriptions?.zh?.value || entity.descriptions?.en?.value;
      output.set(id, { image, label, description });
    }
    await sleep(250);
  }
  return output;
};

const commonsFileName = (tags, wikidataInfo) => {
  if (tags.wikimedia_commons?.startsWith('File:')) return tags.wikimedia_commons.replace(/^File:/i, '');
  return wikidataInfo?.image || null;
};

const stripHtml = (value) => safeText(String(value || '').replace(/<[^>]*>/g, ' '));

const fetchCommonsMetadata = async (fileNames) => {
  const output = new Map();
  for (let index = 0; index < fileNames.length; index += 25) {
    const batch = fileNames.slice(index, index + 25);
    const url = new URL('https://commons.wikimedia.org/w/api.php');
    url.search = new URLSearchParams({
      action: 'query',
      format: 'json',
      origin: '*',
      prop: 'imageinfo',
      iiprop: 'url|extmetadata',
      iiurlwidth: '1280',
      titles: batch.map((name) => `File:${name}`).join('|'),
    });
    const response = await fetch(url, { headers: { 'User-Agent': 'TravelGuideAppDataEnricher/1.1' } });
    if (!response.ok) throw new Error(`Wikimedia Commons returned ${response.status}`);
    const data = await response.json();
    for (const page of Object.values(data.query?.pages || {})) {
      const imageInfo = page.imageinfo?.[0];
      if (!imageInfo?.thumburl && !imageInfo?.url) continue;
      const fileName = String(page.title || '').replace(/^File:/i, '');
      const metadata = imageInfo.extmetadata || {};
      output.set(fileName, {
        url: imageInfo.thumburl || imageInfo.url,
        pageUrl: imageInfo.descriptionurl,
        license: safeText(metadata.LicenseShortName?.value || metadata.UsageTerms?.value || '请查看文件页面'),
        attribution: stripHtml(metadata.Artist?.value || metadata.Credit?.value || ''),
      });
    }
    await sleep(250);
  }
  return output;
};

const baseTags = (tags) => unique([
  tags.tourism, tags.historic, tags.museum, tags.leisure, tags.cuisine,
  tags.stars ? `${tags.stars}星` : null,
]);

const elementId = (cityId, category, element) =>
  `${cityId}-open-${category}-${element.type}-${element.id}`;

const createPoi = ({ city, category, element, wikidataInfo, commonsInfo }) => {
  const tags = element.tags || {};
  const coords = getCoordinates(element);
  const name = safeText(wikidataInfo?.label || getName(tags));
  const exactImage = commonsInfo?.url || null;
  // 只有可追溯到地点本身的图片才入库。没有可信图片时保留为空，
  // 前端会显示带地点名称的专属占位图，避免拿城市图或通用图冒充实景。
  const images = unique([exactImage]);
  const description = safeText(
    tags['description:zh'] || tags.description || wikidataInfo?.description ||
    `${name}是${city.name}的${category === 'spot' ? '旅行参观点' : category === 'hotel' ? '住宿选择' : '餐饮选择'}，具体开放和消费信息请在出行前再次确认。`
  );
  const importedAt = new Date().toISOString();
  const sourceRefs = [
    {
      sourceId: 'openstreetmap',
      externalId: `${element.type}/${element.id}`,
      url: `https://www.openstreetmap.org/${element.type}/${element.id}`,
      importedAt,
    },
    ...(tags.wikidata ? [{
      sourceId: 'wikidata',
      externalId: tags.wikidata,
      url: `https://www.wikidata.org/wiki/${tags.wikidata}`,
      importedAt,
    }] : []),
    ...(exactImage ? [{
      sourceId: 'wikimedia-commons',
      url: commonsInfo?.pageUrl,
      license: commonsInfo?.license,
      attribution: commonsInfo?.attribution,
      importedAt,
    }] : []),
  ];
  const common = {
    id: elementId(city.id, category, element),
    cityId: city.id,
    name,
    type: category,
    description,
    images,
    rating: 0,
    ratingSource: 'unrated',
    priceEstimated: true,
    address: getAddress(tags, city.name),
    hours: tags.opening_hours || undefined,
    phone: tags.phone || tags['contact:phone'] || undefined,
    tags: baseTags(tags),
    platformTags: ['开放数据收录', '出行前请核验'],
    latitude: coords.latitude,
    longitude: coords.longitude,
    osmId: `${element.type}/${element.id}`,
    wikidataId: tags.wikidata || undefined,
    dataSources: ['OpenStreetMap', ...(tags.wikidata ? ['Wikidata'] : []), ...(exactImage ? ['Wikimedia Commons'] : [])],
    sourceRefs,
    verificationStatus: 'open-data',
    imageVerified: Boolean(exactImage),
    imagePlaceholder: !exactImage,
    imageStatus: exactImage ? 'verified' : 'placeholder',
  };

  if (category === 'spot') {
    const isMuseum = tags.tourism === 'museum' || tags.museum;
    return {
      ...common,
      price: 0,
      priceUnknown: true,
      priceStatus: 'unknown',
      duration: tags.tourism === 'theme_park' ? 300 : isMuseum ? 180 : tags.tourism === 'viewpoint' ? 90 : 120,
    };
  }
  if (category === 'hotel') {
    const stars = Number.parseInt(tags.stars, 10);
    return {
      ...common,
      price: Number.isFinite(stars) ? 120 + stars * 140 : 360,
      priceStatus: 'estimated',
      starRating: Number.isFinite(stars) ? stars : undefined,
    };
  }
  return {
    ...common,
    price: 90,
    priceStatus: 'estimated',
    cuisine: tags.cuisine ? tags.cuisine.split(';').join('、') : '当地餐饮',
    signatureDishes: [],
  };
};

const db = JSON.parse((await readFile(inputPath, 'utf8')).replace(/^\uFEFF/, ''));
const spotCityIds = new Set((db.spots || []).map((poi) => poi.cityId));
const hotelCityIds = new Set((db.hotels || []).map((poi) => poi.cityId));
const restaurantCityIds = new Set((db.restaurants || []).map((poi) => poi.cityId));
const targetCandidates = (db.cities || []).filter((city) => {
  if (requestedCityIds.size > 0 && !requestedCityIds.has(city.id)) return false;
  if (onlyMissing && requestedCityIds.size === 0 &&
      spotCityIds.has(city.id) && hotelCityIds.has(city.id) && restaurantCityIds.has(city.id)) return false;
  return Number.isFinite(Number(city.latitude)) && Number.isFinite(Number(city.longitude));
});
const targets = targetCandidates
  .slice(targetOffset, targetOffset + targetLimit)
  .map((city) => [city.id, Number(city.latitude), Number(city.longitude)]);
const cityById = new Map(db.cities.map((city) => [city.id, city]));
const collected = [];
const failures = [];

for (const [cityId, latitude, longitude] of targets) {
  const city = cityById.get(cityId);
  if (!city) {
    failures.push({ cityId, error: 'City not found in database' });
    continue;
  }
  try {
    const response = await fetchOverpass(latitude, longitude);
    const elements = response.elements || [];
    const spots = selectElements(elements, isSpot, spotLimit, latitude, longitude, 'spot');
    const hotels = selectElements(elements, isHotel, hotelLimit, latitude, longitude, 'hotel');
    const restaurants = selectElements(elements, isRestaurant, restaurantLimit, latitude, longitude, 'restaurant');
    collected.push({ city, latitude, longitude, spots, hotels, restaurants });
    console.log(`${city.name}: 景点 ${spots.length} / 住宿 ${hotels.length} / 餐饮 ${restaurants.length}`);
    await sleep(requestDelayMs);
  } catch (error) {
    failures.push({ cityId, error: error.message });
    console.error(`${city.name}: ${error.message}`);
  }
}

const wikidataIds = unique(collected.flatMap((entry) =>
  [...entry.spots, ...entry.hotels, ...entry.restaurants].map((element) => element.tags?.wikidata)
));
const wikidata = await fetchWikidata(wikidataIds);
const commonsFileNames = unique(collected.flatMap((entry) =>
  [...entry.spots, ...entry.hotels, ...entry.restaurants].map((element) =>
    commonsFileName(element.tags || {}, wikidata.get(element.tags?.wikidata))
  )
));
const commonsMetadata = await fetchCommonsMetadata(commonsFileNames);

const existingKeys = {
  spots: new Set(db.spots.map((poi) => `${poi.cityId}:${poi.name}`)),
  hotels: new Set(db.hotels.map((poi) => `${poi.cityId}:${poi.name}`)),
  restaurants: new Set(db.restaurants.map((poi) => `${poi.cityId}:${poi.name}`)),
};
const additions = { spots: [], hotels: [], restaurants: [] };

for (const entry of collected) {
  entry.city.latitude = entry.latitude;
  entry.city.longitude = entry.longitude;
  const categories = [
    ['spots', 'spot', entry.spots],
    ['hotels', 'hotel', entry.hotels],
    ['restaurants', 'restaurant', entry.restaurants],
  ];
  for (const [collectionName, category, elements] of categories) {
    elements.forEach((element) => {
      const poi = createPoi({
        city: entry.city, category, element,
        wikidataInfo: wikidata.get(element.tags?.wikidata),
        commonsInfo: commonsMetadata.get(
          commonsFileName(element.tags || {}, wikidata.get(element.tags?.wikidata))
        ),
      });
      const key = `${poi.cityId}:${poi.name}`;
      if (!existingKeys[collectionName].has(key)) {
        additions[collectionName].push(poi);
        existingKeys[collectionName].add(key);
      }
    });
  }
}

db.spots.push(...additions.spots);
db.hotels.push(...additions.hotels);
db.restaurants.push(...additions.restaurants);
db.dataMetadata = {
  ...(db.dataMetadata || {}),
  schemaVersion: 2,
  lastOpenDataEnrichment: new Date().toISOString(),
  sources: ['OpenStreetMap (ODbL)', 'Wikidata (CC0)', 'Wikimedia Commons (per-file license)'],
  sourcePolicy: '仅持久化开放许可、站内编辑、用户授权或商业授权的数据；地图商业 API 结果不直接入库。',
  note: '开放数据条目的评分为未评分，价格与游览时长为规划估算值，出行前需核验。',
};
db.dataSources = [
  { id: 'openstreetmap', name: 'OpenStreetMap', license: 'ODbL 1.0', url: 'https://www.openstreetmap.org/copyright' },
  { id: 'wikidata', name: 'Wikidata', license: 'CC0 1.0', url: 'https://www.wikidata.org/wiki/Wikidata:Licensing' },
  { id: 'wikimedia-commons', name: 'Wikimedia Commons', license: '按文件页面标注', url: 'https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia' },
  { id: 'editorial', name: '站内编辑数据', license: '站内维护', url: '' },
  { id: 'community', name: '游客贡献', license: '用户授权展示', url: '' },
];

await writeFile(outputPath, `${JSON.stringify(db, null, 2)}\n`, 'utf8');
const report = {
  generatedAt: new Date().toISOString(),
  requestedCities: targets.length,
  completedCities: collected.length,
  failures,
  added: {
    spots: additions.spots.length,
    hotels: additions.hotels.length,
    restaurants: additions.restaurants.length,
    total: additions.spots.length + additions.hotels.length + additions.restaurants.length,
  },
  wikidataEntities: wikidataIds.length,
  exactCommonsImages: [...additions.spots, ...additions.hotels, ...additions.restaurants]
    .filter((poi) => poi.images.some((image) => image.includes('commons.wikimedia.org'))).length,
};
await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(JSON.stringify(report, null, 2));
