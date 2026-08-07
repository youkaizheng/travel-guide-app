import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const serverDirectory = path.resolve(scriptDirectory, '..');
const databasePath = path.resolve(serverDirectory, process.env.DB_FILE || 'db.seed.json');
const reportPath = path.resolve(serverDirectory, process.env.REPORT_FILE || 'data-quality-report.json');

const database = JSON.parse((await readFile(databasePath, 'utf8')).replace(/^\uFEFF/, ''));
const collections = {
  spots: Array.isArray(database.spots) ? database.spots : [],
  hotels: Array.isArray(database.hotels) ? database.hotels : [],
  restaurants: Array.isArray(database.restaurants) ? database.restaurants : [],
};
const cities = Array.isArray(database.cities) ? database.cities : [];
const cityIds = new Set(cities.map((city) => String(city.id)));

const normalize = (value) => String(value || '').normalize('NFKC').replace(/\s+/g, '').toLocaleLowerCase('zh-CN');
const percentage = (part, total) => total ? Number((part / total * 100).toFixed(2)) : 0;
const uniqueCityCoverage = (items) => new Set(items.map((item) => String(item.cityId))).size;
const duplicateGroups = (items, keySelector) => [...items.reduce((groups, item) => {
  const key = keySelector(item);
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(item);
  return groups;
}, new Map()).entries()].filter(([, values]) => values.length > 1);

const collectionProfile = (name, items) => {
  const duplicateIds = duplicateGroups(items, (item) => String(item.id));
  const duplicateNames = duplicateGroups(items, (item) => `${item.cityId}:${normalize(item.name)}`);
  const orphanRows = items.filter((item) => !cityIds.has(String(item.cityId)));
  const missingSource = items.filter((item) =>
    (!Array.isArray(item.sourceRefs) || item.sourceRefs.length === 0) &&
    (!Array.isArray(item.dataSources) || item.dataSources.length === 0)
  );
  const missingExactImage = items.filter((item) =>
    !Array.isArray(item.images) || item.images.length === 0 || item.imagePlaceholder === true
  );
  const invalidCoordinates = items.filter((item) =>
    !Number.isFinite(Number(item.latitude)) || !Number.isFinite(Number(item.longitude)) ||
    Number(item.latitude) < -90 || Number(item.latitude) > 90 ||
    Number(item.longitude) < -180 || Number(item.longitude) > 180
  );
  const unverifiedPrice = items.filter((item) =>
    item.priceUnknown === true || item.priceEstimated === true ||
    ['unknown', 'estimated', 'needs-review'].includes(item.priceStatus)
  );
  const unverifiablePlatformTags = items.filter((item) =>
    Array.isArray(item.platformTags) &&
    item.platformTags.some((tag) => /小红书|抖音|大众点评/.test(String(tag))) &&
    !item.sourceUrl
  );

  return {
    collection: name,
    rows: items.length,
    coveredCities: uniqueCityCoverage(items),
    coverageRate: percentage(uniqueCityCoverage(items), cities.length),
    duplicateIdGroups: duplicateIds.length,
    duplicateNameGroups: duplicateNames.length,
    orphanRows: orphanRows.length,
    missingSourceRows: missingSource.length,
    missingSourceRate: percentage(missingSource.length, items.length),
    placeholderOrMissingImageRows: missingExactImage.length,
    placeholderOrMissingImageRate: percentage(missingExactImage.length, items.length),
    invalidCoordinateRows: invalidCoordinates.length,
    unverifiedPriceRows: unverifiedPrice.length,
    unverifiablePlatformTagRows: unverifiablePlatformTags.length,
    samples: {
      duplicateIds: duplicateIds.slice(0, 10).map(([id, values]) => ({
        id,
        records: values.map((value) => ({ cityId: value.cityId, name: value.name })),
      })),
      orphanIds: orphanRows.slice(0, 10).map((item) => item.id),
      missingSourceIds: missingSource.slice(0, 10).map((item) => item.id),
    },
  };
};

const profiles = Object.entries(collections).map(([name, items]) => collectionProfile(name, items));
const totalPois = Object.values(collections).flat();
const cityCoverage = cities.map((city) => ({
  id: city.id,
  name: city.name,
  spots: collections.spots.filter((item) => item.cityId === city.id).length,
  hotels: collections.hotels.filter((item) => item.cityId === city.id).length,
  restaurants: collections.restaurants.filter((item) => item.cityId === city.id).length,
}));

const criticalIssues = profiles.reduce((sum, profile) =>
  sum + profile.duplicateIdGroups + profile.orphanRows + profile.invalidCoordinateRows, 0
);
const highIssues = cityCoverage.filter((city) =>
  city.spots === 0 || city.hotels === 0 || city.restaurants === 0
).length;

const report = {
  generatedAt: new Date().toISOString(),
  database: path.basename(databasePath),
  schemaVersion: database.dataMetadata?.schemaVersion || 1,
  summary: {
    cities: cities.length,
    totalPois: totalPois.length,
    citiesWithCompleteCategoryCoverage: cityCoverage.filter((city) =>
      city.spots > 0 && city.hotels > 0 && city.restaurants > 0
    ).length,
    citiesMissingAtLeastOneCategory: highIssues,
    criticalIssueCount: criticalIssues,
  },
  collections: profiles,
  cityCoverage,
  thresholds: {
    targetSpotsPerCity: Number(process.env.TARGET_SPOTS_PER_CITY || 8),
    targetHotelsPerCity: Number(process.env.TARGET_HOTELS_PER_CITY || 6),
    targetRestaurantsPerCity: Number(process.env.TARGET_RESTAURANTS_PER_CITY || 9),
  },
};

await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(JSON.stringify(report.summary, null, 2));
console.log(`完整报告：${reportPath}`);

if (process.env.STRICT === '1' && criticalIssues > 0) process.exitCode = 1;
