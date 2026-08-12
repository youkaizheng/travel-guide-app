import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const serverDir = path.resolve(scriptDir, '..');
const inputFiles = process.argv.slice(2).length
  ? process.argv.slice(2).map((file) => path.resolve(file))
  : [path.join(serverDir, 'db.json'), path.join(serverDir, 'db.seed.json')];

const cleanText = (value) => String(value || '')
  .replace(/<[^>]*>/g, ' ')
  .replace(/&nbsp;|&#160;/gi, ' ')
  .replace(/&amp;/gi, '&')
  .replace(/\s+/g, ' ')
  .trim();
const normalizeFileName = (value) => decodeURIComponent(String(value || ''))
  .replace(/^File:/i, '')
  .replace(/_/g, ' ')
  .trim()
  .toLocaleLowerCase();

const fileNameFromCommonsUrl = (rawUrl) => {
  try {
    const url = new URL(rawUrl);
    if (url.hostname === 'commons.wikimedia.org' && url.pathname.toLowerCase().includes('/special:redirect/file/')) {
      return decodeURIComponent(url.pathname.split('/').filter(Boolean).at(-1) || '');
    }
    if (url.hostname !== 'upload.wikimedia.org') return null;
    const parts = url.pathname.split('/').filter(Boolean);
    const thumbIndex = parts.indexOf('thumb');
    const commonsIndex = parts.indexOf('commons');
    const index = thumbIndex >= 0 ? thumbIndex + 3 : commonsIndex >= 0 ? commonsIndex + 3 : -1;
    if (index < 0 || !parts[index]) return null;
    return decodeURIComponent(parts[index]);
  } catch {
    return null;
  }
};

const fetchMetadata = async (fileNames) => {
  const metadata = new Map();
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
      redirects: '1',
      titles: batch.map((name) => `File:${name}`).join('|'),
    });
    const response = await fetch(url, {
      headers: { 'User-Agent': 'TravelGuideAppWikimediaSync/1.0 (metadata attribution sync)' },
    });
    if (!response.ok) throw new Error(`Wikimedia Commons returned ${response.status}`);
    const payload = await response.json();
    for (const page of Object.values(payload.query?.pages || {})) {
      const imageInfo = page.imageinfo?.[0];
      if (!imageInfo?.descriptionurl) continue;
      const ext = imageInfo.extmetadata || {};
      metadata.set(normalizeFileName(page.title), {
        fileName: String(page.title || '').replace(/^File:/i, ''),
        url: imageInfo.thumburl || imageInfo.url,
        pageUrl: imageInfo.descriptionurl,
        license: cleanText(ext.LicenseShortName?.value || ext.UsageTerms?.value || '按文件页面标注'),
        attribution: cleanText(ext.Artist?.value || ext.Credit?.value || 'Wikimedia Commons 贡献者'),
      });
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return metadata;
};

const databases = await Promise.all(inputFiles.map(async (file) => ({
  file,
  data: JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, '')),
})));
const fileNames = [...new Set(databases.flatMap(({ data }) => [
  ...(data.cities || []).map((city) => city.imageUrl),
  ...['spots', 'hotels', 'restaurants'].flatMap((collection) =>
    (data[collection] || []).flatMap((poi) => poi.images || [])),
].map(fileNameFromCommonsUrl).filter(Boolean)))];
const metadata = await fetchMetadata(fileNames);
const syncedAt = new Date().toISOString();
const report = [];

for (const { file, data } of databases) {
  let citiesUpdated = 0;
  let poisUpdated = 0;
  for (const city of data.cities || []) {
    const info = metadata.get(normalizeFileName(fileNameFromCommonsUrl(city.imageUrl)));
    if (!info) continue;
    city.imageUrl = info.url || city.imageUrl;
    city.imageAttribution = info.attribution;
    city.imageLicense = info.license;
    city.imageSourceUrl = info.pageUrl;
    citiesUpdated += 1;
  }
  for (const collection of ['spots', 'hotels', 'restaurants']) {
    for (const poi of data[collection] || []) {
      const commonsImages = (poi.images || []).map((image, index) => ({
        index,
        info: metadata.get(normalizeFileName(fileNameFromCommonsUrl(image))),
      })).filter((item) => item.info);
      if (commonsImages.length === 0) continue;
      const sourceRefs = Array.isArray(poi.sourceRefs) ? poi.sourceRefs : [];
      for (const { index, info } of commonsImages) {
        poi.images[index] = info.url || poi.images[index];
        const existingIndex = sourceRefs.findIndex((source) =>
          source.sourceId === 'wikimedia-commons' &&
          (!source.url || source.url === info.pageUrl || source.externalId === info.fileName));
        const sourceRef = {
          sourceId: 'wikimedia-commons',
          externalId: info.fileName,
          url: info.pageUrl,
          license: info.license,
          attribution: info.attribution,
          importedAt: sourceRefs[existingIndex]?.importedAt || syncedAt,
          verifiedAt: syncedAt,
        };
        if (existingIndex >= 0) sourceRefs[existingIndex] = { ...sourceRefs[existingIndex], ...sourceRef };
        else sourceRefs.push(sourceRef);
      }
      poi.sourceRefs = sourceRefs;
      poi.imageVerified = true;
      poi.imageStatus = 'verified';
      poisUpdated += 1;
    }
  }
  data.dataMetadata = {
    ...(data.dataMetadata || {}),
    lastWikimediaMetadataSync: syncedAt,
  };
  await writeFile(file, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  report.push({ file: path.basename(file), citiesUpdated, poisUpdated });
}

console.log(JSON.stringify({ requestedFiles: fileNames.length, resolvedFiles: metadata.size, databases: report }, null, 2));
