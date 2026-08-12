import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const serverDirectory = path.resolve(scriptDirectory, '..');
const argumentsSet = new Set(process.argv.slice(2));
const argumentValue = (name) => process.argv.slice(2).find((item) => item.startsWith(`${name}=`))?.slice(name.length + 1);
const databasePath = path.resolve(serverDirectory, process.env.GUIDE_DB_FILE || process.env.DB_FILE || 'db.json');
const reportPath = path.resolve(serverDirectory, process.env.GUIDE_REPORT_FILE || 'guide-collection-report.json');
const importGuidesFrom = argumentValue('--import-guides-from');
const networkEnabled = argumentsSet.has('--network') || process.env.GUIDE_CRAWL_NETWORK === '1';
const refreshNetwork = argumentsSet.has('--refresh-network') || process.env.GUIDE_CRAWL_REFRESH === '1';
const requestedCityIds = new Set(
  [argumentValue('--city'), process.env.TARGET_CITY_ID, process.env.TARGET_CITY_IDS]
    .flatMap((value) => String(value || '').split(','))
    .map((value) => value.trim())
    .filter(Boolean)
);
const limit = Math.max(0, Number.parseInt(argumentValue('--limit') || process.env.TARGET_LIMIT || '0', 10));
const delayMs = Math.max(500, Number.parseInt(process.env.GUIDE_CRAWL_DELAY_MS || '800', 10));
const enabledProviders = new Set(
  String(argumentValue('--providers') || process.env.GUIDE_CRAWL_PROVIDERS || 'wikivoyage,zhihu,douyin,xiaohongshu,dianping')
    .split(',').map((item) => item.trim()).filter(Boolean)
);

const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const safeText = (value, maximum = 20_000) => String(value || '')
  .replace(/<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&#160;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/&quot;/gi, '"')
  .replace(/&#39;/gi, "'")
  .replace(/\s+/g, ' ')
  .trim()
  .slice(0, maximum);
const normalize = (value) => safeText(value).normalize('NFKC').replace(/\s+/g, '').toLocaleLowerCase('zh-CN');
const unique = (values) => [...new Set(values.filter(Boolean))];
const hash = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');
const stableId = (...values) => `travel-guide-${hash(values.join('|')).slice(0, 20)}`;
const now = () => new Date().toISOString();

const fetchJson = async (url, options = {}, retries = 2) => {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25_000);
    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'User-Agent': 'TravelGuideKnowledgeCollector/1.0 (licensed-source import; contact: site administrator)',
          ...(options.headers || {}),
        },
      });
      if (response.status === 429 && attempt < retries) {
        await sleep(delayMs * (attempt + 2));
        continue;
      }
      if (!response.ok) throw new Error(`HTTP ${response.status} ${response.statusText}`);
      return await response.json();
    } catch (error) {
      lastError = error;
      if (attempt < retries) await sleep(delayMs * (attempt + 1));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
};

const firstValue = (item, keys) => {
  for (const key of keys) {
    const value = key.split('.').reduce((current, part) => current?.[part], item);
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
};

const findItems = (payload, depth = 0) => {
  if (depth > 5 || payload === null || payload === undefined) return [];
  if (Array.isArray(payload)) return payload;
  if (typeof payload !== 'object') return [];
  for (const key of ['items', 'results', 'list', 'data', 'content', 'aweme_list', 'search_result']) {
    const value = payload[key];
    if (Array.isArray(value)) return value;
    const nested = findItems(value, depth + 1);
    if (nested.length) return nested;
  }
  return [];
};

const inferPlaces = (text, cityPois) => {
  const normalizedText = normalize(text);
  return cityPois
    .filter((poi) => poi.name && normalizedText.includes(normalize(poi.name)))
    .slice(0, 30)
    .map((poi) => ({ id: poi.id, name: poi.name, type: poi.type }));
};

const explicitlyMatchesCity = (city, title) => {
  const cityName = normalize(city.name);
  const normalizedTitle = normalize(title);
  return normalizedTitle === cityName ||
    normalizedTitle.startsWith(`${cityName}/`) ||
    normalizedTitle === `${cityName}市`;
};

const makeGuide = ({ city, sourceId, externalId, title, summary, content = '', sourceUrl = '', license,
  author = '', publishedAt = null, engagement = {}, tags = [], cityPois, sourceType = 'official-api' }) => {
  const cleanTitle = safeText(title, 180) || `${city.name}旅行攻略`;
  const cleanContent = safeText(content, sourceId === 'wikivoyage' ? 18_000 : 1_200);
  const cleanSummary = safeText(summary || cleanContent, 800);
  const identity = externalId || sourceUrl || hash(`${cleanTitle}|${cleanSummary}`);
  const collectedAt = now();
  return {
    id: stableId(sourceId, city.id, identity),
    cityId: city.id,
    cityName: city.name,
    title: cleanTitle,
    summary: cleanSummary,
    content: sourceId === 'wikivoyage' || sourceId === 'editorial' ? cleanContent : '',
    tags: unique([city.name, '旅行攻略', ...tags.map((tag) => safeText(tag, 30))]).slice(0, 20),
    places: inferPlaces(`${cleanTitle} ${cleanSummary} ${cleanContent}`, cityPois),
    source: {
      id: sourceId,
      externalId: String(identity),
      url: String(sourceUrl || ''),
      license,
      author: safeText(author, 100),
      sourceType,
    },
    engagement: {
      likes: Number(engagement.likes || 0),
      comments: Number(engagement.comments || 0),
      favorites: Number(engagement.favorites || 0),
      shares: Number(engagement.shares || 0),
    },
    publishedAt,
    collectedAt,
    updatedAt: collectedAt,
    contentHash: hash(`${cleanTitle}|${cleanSummary}|${cleanContent}`),
    status: 'published',
  };
};

const editorialGuide = (city, cityPois) => {
  const spots = cityPois.filter((poi) => poi.type === 'spot').sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0)).slice(0, 8);
  const restaurants = cityPois.filter((poi) => poi.type === 'restaurant').sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0)).slice(0, 9);
  const hotels = cityPois.filter((poi) => poi.type === 'hotel').sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0)).slice(0, 5);
  const days = Math.max(1, Math.min(5, Number(city.recommendedDays || 3)));
  const spotText = spots.length ? spots.map((item) => item.name).join('、') : '当地博物馆、城市公园和历史街区';
  const mealText = restaurants.length ? restaurants.map((item) => item.name).join('、') : '当地特色早餐、午餐和晚餐';
  const hotelText = hotels.length ? hotels.map((item) => item.name).join('、') : '靠近当天终点的正规住宿';
  const content = [
    `${city.name}建议安排${days}天。优先游览：${spotText}。`,
    `餐饮可从${mealText}中按距离、营业时间和预算选择，每天三餐尽量不重复。`,
    `住宿可从${hotelText}中选择，优先靠近当天终点或次日首站。`,
    '实际门票、营业时间、预约规定和交通状况可能变化，出发前应查看地点官方通知。',
  ].join('\n\n');
  return makeGuide({
    city,
    sourceId: 'editorial',
    externalId: `baseline-${city.id}-v1`,
    title: `${city.name}${days}日旅行基础攻略`,
    summary: `${city.description || `${city.name}城市旅行指南`}。覆盖景点、三餐、住宿与出行核验提示。`,
    content,
    sourceUrl: '',
    license: '站内编辑数据',
    cityPois,
    sourceType: 'editorial',
    tags: [...(city.tags || []), `${days}日游`],
  });
};

const collectWikivoyage = async (city, cityPois) => {
  const url = new URL('https://zh.wikivoyage.org/w/api.php');
  url.search = new URLSearchParams({
    action: 'query', format: 'json', origin: '*',
    titles: `${city.name}|${city.name}市`,
    prop: 'extracts|info', inprop: 'url', explaintext: '1', exsectionformat: 'plain', exlimit: '2', redirects: '1',
  });
  const payload = await fetchJson(url);
  const pages = Object.values(payload.query?.pages || {})
    .filter((page) => !page.missing && safeText(page.extract).length >= 80 && explicitlyMatchesCity(city, page.title))
    .sort((left, right) => {
      const leftExact = normalize(left.title).includes(normalize(city.name)) ? 1 : 0;
      const rightExact = normalize(right.title).includes(normalize(city.name)) ? 1 : 0;
      return rightExact - leftExact || safeText(right.extract).length - safeText(left.extract).length;
    })
    .slice(0, 2);
  return pages.slice(0, 1).map((page) => makeGuide({
    city, sourceId: 'wikivoyage', externalId: page.pageid,
    title: page.title, summary: safeText(page.extract, 800), content: page.extract,
    sourceUrl: page.fullurl || `https://zh.wikivoyage.org/?curid=${page.pageid}`,
    license: 'CC BY-SA 4.0', cityPois, sourceType: 'open-license',
  }));
};

const normalizeOfficialItems = ({ city, cityPois, sourceId, payload, license }) => findItems(payload).slice(0, 10).map((item, index) => {
  const title = firstValue(item, ['title', 'name', 'content.title', 'aweme_info.desc', 'desc']);
  const summary = firstValue(item, ['summary', 'excerpt', 'description', 'content', 'text', 'aweme_info.desc', 'snippet']);
  const sourceUrl = firstValue(item, ['url', 'share_url', 'link', 'content.url', 'aweme_info.share_url']);
  const externalId = firstValue(item, ['id', 'item_id', 'content.id', 'aweme_id', 'aweme_info.aweme_id']) || `${index}-${hash(`${title}|${summary}`).slice(0, 12)}`;
  if (!title && !summary) return null;
  return makeGuide({
    city, cityPois, sourceId, externalId, title: title || `${city.name}旅游攻略`, summary,
    sourceUrl, license, sourceType: 'official-api',
    author: firstValue(item, ['author.name', 'author.nickname', 'user.name', 'aweme_info.author.nickname']),
    publishedAt: firstValue(item, ['published_at', 'created_at', 'create_time']),
    engagement: {
      likes: firstValue(item, ['like_count', 'voteup_count', 'statistics.digg_count', 'aweme_info.statistics.digg_count']),
      comments: firstValue(item, ['comment_count', 'statistics.comment_count', 'aweme_info.statistics.comment_count']),
      favorites: firstValue(item, ['favorite_count', 'collect_count', 'statistics.collect_count']),
      shares: firstValue(item, ['share_count', 'statistics.share_count']),
    },
  });
}).filter(Boolean);

const collectZhihu = async (city, cityPois) => {
  const secret = String(process.env.ZHIHU_ACCESS_SECRET || '').trim();
  if (!secret) return [];
  const url = new URL('https://developer.zhihu.com/api/v1/content/zhihu_search');
  url.searchParams.set('Query', `${city.name}旅游攻略`);
  const payload = await fetchJson(url, { headers: { Authorization: `Bearer ${secret}`, 'X-Request-Timestamp': String(Math.floor(Date.now() / 1000)) } });
  return normalizeOfficialItems({ city, cityPois, sourceId: 'zhihu', payload, license: '知乎开放平台授权范围' });
};

const collectDouyin = async (city, cityPois) => {
  const token = String(process.env.DOUYIN_ACCESS_TOKEN || '').trim();
  if (!token) return [];
  const url = new URL('https://open.douyin.com/dy_open_api/v2/search/video/');
  url.search = new URLSearchParams({ keyword: `${city.name}旅游攻略`, count: '10', cursor: '0', device_id: hash(city.id).slice(0, 18).replace(/[a-f]/g, '1') });
  const payload = await fetchJson(url, { headers: { 'access-token': token } });
  return normalizeOfficialItems({ city, cityPois, sourceId: 'douyin', payload, license: '抖音开放平台授权范围' });
};

const collectAuthorizedFeed = async (city, cityPois, sourceId, environmentPrefix) => {
  const template = String(process.env[`${environmentPrefix}_GUIDE_API_URL`] || '').trim();
  const token = String(process.env[`${environmentPrefix}_GUIDE_API_TOKEN`] || '').trim();
  const authorized = String(process.env[`${environmentPrefix}_DATA_LICENSE`] || '').toLowerCase() === 'authorized';
  if (!template || !authorized) return [];
  const query = `${city.name}旅游攻略`;
  const url = template.replaceAll('{city}', encodeURIComponent(city.name)).replaceAll('{query}', encodeURIComponent(query));
  const payload = await fetchJson(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  return normalizeOfficialItems({ city, cityPois, sourceId, payload, license: '已获书面/商业授权的数据接口' });
};

const database = JSON.parse((await readFile(databasePath, 'utf8')).replace(/^\uFEFF/, ''));
database.travelGuides = Array.isArray(database.travelGuides) ? database.travelGuides : [];
const cityById = new Map((database.cities || []).map((city) => [String(city.id), city]));
database.travelGuides = database.travelGuides.filter((guide) => {
  if (guide.source?.id !== 'wikivoyage') return true;
  const city = cityById.get(String(guide.cityId));
  return city && explicitlyMatchesCity(city, guide.title);
});
if (importGuidesFrom) {
  const sourceDatabase = JSON.parse((await readFile(path.resolve(importGuidesFrom), 'utf8')).replace(/^\uFEFF/, ''));
  const importedById = new Map(database.travelGuides.map((guide) => [String(guide.id), guide]));
  for (const guide of sourceDatabase.travelGuides || []) {
    const city = cityById.get(String(guide.cityId));
    if (guide.source?.id === 'wikivoyage' && city && explicitlyMatchesCity(city, guide.title)) {
      importedById.set(String(guide.id), guide);
    }
  }
  database.travelGuides = [...importedById.values()];
}
database.guideKnowledge = Array.isArray(database.guideKnowledge) ? database.guideKnowledge : [];
database.guideCrawlRuns = Array.isArray(database.guideCrawlRuns) ? database.guideCrawlRuns : [];
database.guideSources = Array.isArray(database.guideSources) ? database.guideSources : [];
const allPois = [
  ...(database.spots || []).map((item) => ({ ...item, type: 'spot' })),
  ...(database.hotels || []).map((item) => ({ ...item, type: 'hotel' })),
  ...(database.restaurants || []).map((item) => ({ ...item, type: 'restaurant' })),
];
let cities = (database.cities || []).filter((city) => requestedCityIds.size === 0 || requestedCityIds.has(String(city.id)));
if (limit) cities = cities.slice(0, limit);

const backupDirectory = path.join(serverDirectory, 'data', 'crawl-backups');
await mkdir(backupDirectory, { recursive: true });
await copyFile(databasePath, path.join(backupDirectory, `${path.basename(databasePath)}.${Date.now()}.bak`));

const run = { id: `guide-crawl-${Date.now()}`, startedAt: now(), finishedAt: null, networkEnabled, cityCount: cities.length, status: 'running', providers: {}, errors: [] };
const guidesById = new Map(database.travelGuides.map((guide) => [String(guide.id), guide]));
const providerCounts = { editorial: 0, wikivoyage: 0, zhihu: 0, douyin: 0, xiaohongshu: 0, dianping: 0 };
const upsert = (guide) => {
  const previous = guidesById.get(guide.id);
  guidesById.set(guide.id, previous ? { ...previous, ...guide, collectedAt: previous.collectedAt || guide.collectedAt } : guide);
  providerCounts[guide.source.id] = (providerCounts[guide.source.id] || 0) + 1;
};

const providers = [
  ['wikivoyage', collectWikivoyage],
  ['zhihu', collectZhihu],
  ['douyin', collectDouyin],
  ['xiaohongshu', (city, pois) => collectAuthorizedFeed(city, pois, 'xiaohongshu', 'XIAOHONGSHU')],
  ['dianping', (city, pois) => collectAuthorizedFeed(city, pois, 'dianping', 'DIANPING')],
];

for (let index = 0; index < cities.length; index += 1) {
  const city = cities[index];
  const cityPois = allPois.filter((poi) => poi.cityId === city.id);
  upsert(editorialGuide(city, cityPois));
  if (networkEnabled) {
    for (const [providerId, collector] of providers) {
      if (!enabledProviders.has(providerId)) continue;
      const alreadyCollected = [...guidesById.values()].some((guide) =>
        guide.cityId === city.id && guide.source?.id === providerId
      );
      if (alreadyCollected && !refreshNetwork) continue;
      try {
        const results = await collector(city, cityPois);
        results.forEach(upsert);
      } catch (error) {
        run.errors.push({ cityId: city.id, provider: providerId, message: safeText(error?.message || error, 300) });
      }
      await sleep(delayMs);
    }
  }
  if ((index + 1) % 20 === 0 || index === cities.length - 1) console.log(`[guide-crawl] ${index + 1}/${cities.length} ${city.name}`);
}

database.travelGuides = [...guidesById.values()].sort((left, right) => left.cityId.localeCompare(right.cityId) || left.source.id.localeCompare(right.source.id));
const allGuidesByCity = database.travelGuides.reduce((map, guide) => {
  if (!map.has(guide.cityId)) map.set(guide.cityId, []);
  map.get(guide.cityId).push(guide);
  return map;
}, new Map());
const existingKnowledge = new Map(database.guideKnowledge.map((item) => [item.cityId, item]));
for (const city of database.cities || []) {
  const cityGuides = allGuidesByCity.get(city.id) || [];
  const cityPois = allPois.filter((poi) => poi.cityId === city.id);
  const poiById = new Map(cityPois.map((poi) => [poi.id, poi]));
  const guidePlaceIds = unique(cityGuides.flatMap((guide) =>
    (guide.places || []).map((place) => place.id).filter((id) => poiById.has(id))
  ));
  const rankedIds = (type, limit) => unique([
    ...guidePlaceIds.filter((id) => poiById.get(id)?.type === type),
    ...cityPois.filter((poi) => poi.type === type)
      .sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0))
      .map((poi) => poi.id),
  ]).slice(0, limit);
  const knowledge = {
    id: `guide-knowledge-${city.id}`,
    cityId: city.id,
    cityName: city.name,
    recommendedDays: Math.max(1, Math.min(5, Number(city.recommendedDays || 3))),
    sourceGuideIds: cityGuides.map((guide) => guide.id),
    sourcePlatforms: unique(cityGuides.map((guide) => guide.source.id)),
    highlights: rankedIds('spot', 12),
    restaurants: rankedIds('restaurant', 12),
    stays: rankedIds('hotel', 8),
    guideCount: cityGuides.length,
    updatedAt: now(),
  };
  existingKnowledge.set(city.id, { ...(existingKnowledge.get(city.id) || {}), ...knowledge });
}
database.guideKnowledge = [...existingKnowledge.values()];
database.guideSources = [
  { id: 'editorial', name: '站内编辑与开放地点数据', mode: 'local', license: '站内维护/上游开放许可', enabled: true },
  { id: 'wikivoyage', name: 'Wikivoyage', mode: 'open-api', license: 'CC BY-SA 4.0', enabled: networkEnabled && enabledProviders.has('wikivoyage') },
  { id: 'zhihu', name: '知乎开放平台', mode: 'official-api', license: '平台授权范围', enabled: Boolean(process.env.ZHIHU_ACCESS_SECRET) },
  { id: 'douyin', name: '抖音开放平台', mode: 'official-api', license: '平台授权范围', enabled: Boolean(process.env.DOUYIN_ACCESS_TOKEN) },
  { id: 'xiaohongshu', name: '小红书授权数据接口', mode: 'authorized-feed', license: '书面/商业授权', enabled: process.env.XIAOHONGSHU_DATA_LICENSE === 'authorized' },
  { id: 'dianping', name: '大众点评授权数据接口', mode: 'authorized-feed', license: '书面/商业授权', enabled: process.env.DIANPING_DATA_LICENSE === 'authorized' },
];
run.finishedAt = now();
run.status = run.errors.length ? 'completed-with-errors' : 'completed';
run.providers = providerCounts;
run.totalGuides = database.travelGuides.length;
database.guideCrawlRuns = [run, ...database.guideCrawlRuns.filter((item) => item.id !== run.id)].slice(0, 50);
database.dataMetadata = {
  ...(database.dataMetadata || {}), schemaVersion: Math.max(3, Number(database.dataMetadata?.schemaVersion || 1)),
  guideCoverageCities: new Set(database.travelGuides.map((guide) => guide.cityId)).size,
  guideCount: database.travelGuides.length,
  lastGuideCollectionAt: run.finishedAt,
};

const totalBySource = database.travelGuides.reduce((counts, guide) => {
  const sourceId = guide.source?.id || 'unknown';
  counts[sourceId] = (counts[sourceId] || 0) + 1;
  return counts;
}, {});

await writeFile(databasePath, `${JSON.stringify(database, null, 2)}\n`, 'utf8');
const coverage = (database.cities || []).map((city) => ({
  cityId: city.id, cityName: city.name,
  guideCount: (allGuidesByCity.get(city.id) || []).length,
  sources: unique((allGuidesByCity.get(city.id) || []).map((guide) => guide.source.id)),
}));
const report = {
  generatedAt: now(), database: path.basename(databasePath), networkEnabled,
  summary: {
    cities: database.cities?.length || 0,
    coveredCities: coverage.filter((item) => item.guideCount > 0).length,
    totalGuides: database.travelGuides.length,
    providerCounts,
    totalBySource,
    errors: run.errors.length,
  },
  sourceConfiguration: database.guideSources,
  missingCities: coverage.filter((item) => item.guideCount === 0),
  coverage,
  errors: run.errors,
};
await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(JSON.stringify(report.summary, null, 2));
console.log(`[guide-crawl] database=${databasePath}`);
console.log(`[guide-crawl] report=${reportPath}`);
