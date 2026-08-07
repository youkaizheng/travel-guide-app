import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const serverDirectory = path.resolve(scriptDirectory, '..');
const inputPath = path.resolve(serverDirectory, process.env.INPUT_DB || 'db.seed.json');
const outputPath = path.resolve(serverDirectory, process.env.OUTPUT_DB || 'db.enriched.json');
const cacheDirectory = path.resolve(serverDirectory, 'data');
const cachePath = path.resolve(cacheDirectory, 'nominatim-city-cache.json');
const requestDelayMs = Math.max(1100, Number(process.env.REQUEST_DELAY_MS || 1100));
const targetIds = new Set(String(process.env.TARGET_CITY_IDS || '').split(',').map((id) => id.trim()).filter(Boolean));
const targetOffset = Math.max(0, Number(process.env.TARGET_OFFSET || 0));
const targetLimit = Math.max(1, Number(process.env.TARGET_LIMIT || 25));
const updateThresholdKm = Math.max(1, Number(process.env.UPDATE_THRESHOLD_KM || 20));
const forceRefresh = process.env.FORCE_REFRESH === '1';
const userAgent = 'TravelGuideAppDataMaintainer/1.0 (+https://github.com/youkaizheng/travel-guide-app)';

const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const radians = (value) => value * Math.PI / 180;
const distanceKm = (aLat, aLon, bLat, bLon) => {
  const deltaLat = radians(bLat - aLat);
  const deltaLon = radians(bLon - aLon);
  const value = Math.sin(deltaLat / 2) ** 2 +
    Math.cos(radians(aLat)) * Math.cos(radians(bLat)) * Math.sin(deltaLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
};

const normalizeCityName = (value) => String(value || '').normalize('NFKC').replace(/市$/u, '').replace(/\s+/g, '');

const fetchSettlementCenter = async (cityName, latitude, longitude) => {
  const query = `[out:json][timeout:20];
    nwr(around:200000,${latitude},${longitude})["place"~"city|town"]["name"];
    out center 200;`;
  const endpoints = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
  ];
  let lastError;
  for (const endpoint of endpoints) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 25_000);
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'User-Agent': userAgent, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ data: query }),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!response.ok) throw new Error(`Overpass returned ${response.status}`);
      const data = await response.json();
      const matching = (data.elements || []).filter((element) =>
        normalizeCityName(element.tags?.['name:zh'] || element.tags?.name) === normalizeCityName(cityName)
      );
      if (matching.length === 0) return null;
      return matching.map((element) => ({
        latitude: Number(element.lat ?? element.center?.lat),
        longitude: Number(element.lon ?? element.center?.lon),
        osmType: element.type,
        osmId: element.id,
      })).filter((element) => Number.isFinite(element.latitude) && Number.isFinite(element.longitude))
        .sort((left, right) =>
          distanceKm(latitude, longitude, left.latitude, left.longitude) -
          distanceKm(latitude, longitude, right.latitude, right.longitude)
        )[0] || null;
    } catch (error) {
      lastError = error;
    }
  }
  if (lastError) console.warn(`${cityName}: ${lastError.message}`);
  return null;
};

await mkdir(cacheDirectory, { recursive: true });
const database = JSON.parse((await readFile(inputPath, 'utf8')).replace(/^\uFEFF/, ''));
let cache = {};
try {
  cache = JSON.parse((await readFile(cachePath, 'utf8')).replace(/^\uFEFF/, ''));
} catch {
  cache = {};
}

const candidates = (targetIds.size
  ? database.cities.filter((city) => targetIds.has(city.id))
  : database.cities.slice(targetOffset, targetOffset + targetLimit));
const updates = [];
const failures = [];

for (const [index, city] of candidates.entries()) {
  const query = `${city.name}, ${city.province}, 中国`;
  let result = forceRefresh ? null : cache[city.id];
  try {
    if (!result) {
      const url = new URL('https://nominatim.openstreetmap.org/search');
      url.search = new URLSearchParams({
        q: query,
        format: 'jsonv2',
        addressdetails: '1',
        countrycodes: 'cn',
        featuretype: 'settlement',
        limit: '5',
        'accept-language': 'zh-CN',
      });
      const response = await fetch(url, {
        headers: { 'User-Agent': userAgent, 'Accept-Language': 'zh-CN' },
      });
      if (!response.ok) throw new Error(`Nominatim returned ${response.status}`);
      const results = await response.json();
      result = results.find((item) =>
        String(item.display_name || '').includes(city.province.replace(/省|市|自治区|壮族|回族|维吾尔/g, ''))
      ) || results[0];
      if (!result) throw new Error('No matching settlement');
      const geocodedLatitude = Number(result.lat);
      const geocodedLongitude = Number(result.lon);
      const geocodeDelta = distanceKm(
        Number(city.latitude), Number(city.longitude), geocodedLatitude, geocodedLongitude
      );
      if (geocodeDelta >= updateThresholdKm) {
        const settlement = await fetchSettlementCenter(city.name, geocodedLatitude, geocodedLongitude);
        if (settlement) {
          result = {
            ...result,
            lat: String(settlement.latitude),
            lon: String(settlement.longitude),
            center_osm_type: settlement.osmType,
            center_osm_id: settlement.osmId,
          };
        } else {
          result = {
            ...result,
            lat: String(city.latitude),
            lon: String(city.longitude),
            retained_existing_center: true,
          };
        }
      }
      cache[city.id] = result;
      await writeFile(cachePath, `${JSON.stringify(cache, null, 2)}\n`, 'utf8');
      await sleep(requestDelayMs);
    }

    const latitude = Number(result.lat);
    const longitude = Number(result.lon);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) throw new Error('Invalid coordinates');
    const delta = distanceKm(Number(city.latitude), Number(city.longitude), latitude, longitude);
    if (delta >= updateThresholdKm || !Number.isFinite(Number(city.latitude)) || !Number.isFinite(Number(city.longitude))) {
      updates.push({
        id: city.id,
        name: city.name,
        from: [city.latitude, city.longitude],
        to: [latitude, longitude],
        distanceKm: Number(delta.toFixed(1)),
      });
      city.latitude = latitude;
      city.longitude = longitude;
    }
    if (!result.retained_existing_center) {
      city.coordinateSource = result.center_osm_id ? 'OpenStreetMap Overpass' : 'OpenStreetMap Nominatim';
      city.coordinateSourceId = result.center_osm_id
        ? `${result.center_osm_type}/${result.center_osm_id}`
        : `${result.osm_type || ''}/${result.osm_id || ''}`;
      city.coordinateVerifiedAt = new Date().toISOString();
    }
    console.log(`[${index + 1}/${candidates.length}] ${city.name}: ${delta.toFixed(1)} km`);
  } catch (error) {
    failures.push({ id: city.id, name: city.name, error: error.message });
    console.error(`[${index + 1}/${candidates.length}] ${city.name}: ${error.message}`);
  }
}

database.dataMetadata = {
  ...(database.dataMetadata || {}),
  lastCityCoordinateAudit: new Date().toISOString(),
  cityCoordinateSource: 'OpenStreetMap Nominatim (ODbL)',
};
await writeFile(outputPath, `${JSON.stringify(database, null, 2)}\n`, 'utf8');
console.log(JSON.stringify({ checked: candidates.length, updated: updates.length, failures, outputPath }, null, 2));
