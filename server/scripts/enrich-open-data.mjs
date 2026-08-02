import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const serverDir = path.resolve(scriptDir, '..');
const inputPath = path.join(serverDir, process.env.INPUT_DB || 'db.json');
const outputPath = path.join(serverDir, 'db.enriched.json');
const reportPath = path.join(serverDir, 'enrichment-report.json');

const allTargets = [
  ['shanghai', 31.2304, 121.4737],
  ['tianjin', 39.0842, 117.2009],
  ['ningbo', 29.8683, 121.5440],
  ['wuxi', 31.4912, 120.3119],
  ['quanzhou', 24.8741, 118.6758],
  ['nanchang', 28.6820, 115.8579],
  ['haikou', 20.0444, 110.1999],
  ['zhuhai', 22.2710, 113.5767],
  ['fushan', 23.0218, 113.1219],
  ['nanning', 22.8170, 108.3665],
  ['leshan', 29.5521, 103.7660],
  ['xining', 36.6171, 101.7782],
  ['yinchuan', 38.4872, 106.2309],
  ['yantai', 37.4639, 121.4479],
  ['weihai', 37.5091, 122.1164],
  ['taian', 36.2001, 117.0870],
  ['yichang', 30.6918, 111.2865],
  ['zhangye', 38.9270, 100.4494],
  ['jiuquan', 39.7321, 98.4941],
  ['qinhuangdao', 39.9354, 119.5977],
  ['chengde', 40.9520, 117.9634],
  ['beihai', 21.4733, 109.1198],
  ['chaozhou', 23.6573, 116.6226],
  ['shaoxing', 30.0000, 120.5833],
  ['jiaxing', 30.7469, 120.7555],
  ['hefei', 31.8206, 117.2272],
];
const requestedCityId = process.env.TARGET_CITY_ID;
const targetOffset = Number.parseInt(process.env.TARGET_OFFSET || '0', 10);
const targetLimit = Number.parseInt(process.env.TARGET_LIMIT || String(allTargets.length), 10);
const targets = requestedCityId
  ? allTargets.filter(([cityId]) => cityId === requestedCityId)
  : allTargets.slice(targetOffset, targetOffset + targetLimit);
const spotLimit = Number.parseInt(process.env.SPOT_LIMIT || '16', 10);
const hotelLimit = Number.parseInt(process.env.HOTEL_LIMIT || '12', 10);
const restaurantLimit = Number.parseInt(process.env.RESTAURANT_LIMIT || '18', 10);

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
    const key = name.toLocaleLowerCase('zh-CN');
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
      action: 'wbgetentities', ids: batch.join('|'), props: 'claims|descriptions',
      languages: 'zh|en', format: 'json', origin: '*',
    });
    const response = await fetch(url, { headers: { 'User-Agent': 'TravelGuideAppDataEnricher/1.0' } });
    if (!response.ok) throw new Error(`Wikidata returned ${response.status}`);
    const data = await response.json();
    for (const [id, entity] of Object.entries(data.entities || {})) {
      const image = entity.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
      const description = entity.descriptions?.zh?.value || entity.descriptions?.en?.value;
      output.set(id, { image, description });
    }
    await sleep(250);
  }
  return output;
};

const commonsImageUrl = (fileName) => fileName
  ? `https://commons.wikimedia.org/wiki/Special:Redirect/file/${encodeURIComponent(fileName.replace(/^File:/i, '').replace(/ /g, '_'))}?width=1280`
  : null;

const directImage = (tags, wikidataInfo) => {
  if (/^https?:\/\//.test(tags.image || '')) return tags.image;
  if (tags.wikimedia_commons?.startsWith('File:')) return commonsImageUrl(tags.wikimedia_commons);
  return commonsImageUrl(wikidataInfo?.image);
};

const baseTags = (tags) => unique([
  tags.tourism, tags.historic, tags.museum, tags.leisure, tags.cuisine,
  tags.stars ? `${tags.stars}星` : null,
]);

const elementId = (cityId, category, element) =>
  `${cityId}-open-${category}-${element.type}-${element.id}`;

const createPoi = ({ city, category, element, wikidataInfo }) => {
  const tags = element.tags || {};
  const coords = getCoordinates(element);
  const name = getName(tags);
  const exactImage = directImage(tags, wikidataInfo);
  // 只有可追溯到地点本身的图片才入库。没有可信图片时保留为空，
  // 前端会显示带地点名称的专属占位图，避免拿城市图或通用图冒充实景。
  const images = unique([exactImage]);
  const description = safeText(
    tags['description:zh'] || tags.description || wikidataInfo?.description ||
    `${name}是${city.name}的${category === 'spot' ? '旅行参观点' : category === 'hotel' ? '住宿选择' : '餐饮选择'}，具体开放和消费信息请在出行前再次确认。`
  );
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
  };

  if (category === 'spot') {
    const isMuseum = tags.tourism === 'museum' || tags.museum;
    return {
      ...common,
      price: 0,
      priceUnknown: true,
      duration: tags.tourism === 'theme_park' ? 300 : isMuseum ? 180 : tags.tourism === 'viewpoint' ? 90 : 120,
    };
  }
  if (category === 'hotel') {
    const stars = Number.parseInt(tags.stars, 10);
    return {
      ...common,
      price: Number.isFinite(stars) ? 120 + stars * 140 : 360,
      starRating: Number.isFinite(stars) ? stars : undefined,
    };
  }
  return {
    ...common,
    price: 90,
    cuisine: tags.cuisine ? tags.cuisine.split(';').join('、') : '当地餐饮',
    signatureDishes: [],
  };
};

const db = JSON.parse(await readFile(inputPath, 'utf8'));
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
    await sleep(900);
  } catch (error) {
    failures.push({ cityId, error: error.message });
    console.error(`${city.name}: ${error.message}`);
  }
}

const wikidataIds = unique(collected.flatMap((entry) =>
  [...entry.spots, ...entry.hotels, ...entry.restaurants].map((element) => element.tags?.wikidata)
));
const wikidata = await fetchWikidata(wikidataIds);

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
  lastOpenDataEnrichment: new Date().toISOString(),
  sources: ['OpenStreetMap (ODbL)', 'Wikidata (CC0)', 'Wikimedia Commons (per-file license)'],
  note: '开放数据条目的评分为未评分，价格与游览时长为规划估算值，出行前需核验。',
};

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
