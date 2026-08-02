import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const serverDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const databasePath = path.resolve(serverDirectory, process.env.INPUT_DB || 'db.enriched.json')

const typeLabels = {
  spot: '景点',
  hotel: '住宿',
  restaurant: '餐饮',
}

const palettes = {
  spot: ['#123B5D', '#1D7A8C', '#72D6C9'],
  hotel: ['#34255A', '#6B4AA5', '#D7B9FF'],
  restaurant: ['#5B2D1F', '#B85C38', '#FFD09B'],
}

const escapeXml = (value) => String(value || '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')

const createPlacePlaceholder = (poi) => {
  const [from, to, accent] = palettes[poi.type] || palettes.spot
  const label = typeLabels[poi.type] || '地点'
  const name = escapeXml(String(poi.name || label).slice(0, 22))
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>
      <pattern id="p" width="64" height="64" patternUnits="userSpaceOnUse"><circle cx="8" cy="8" r="2" fill="white" opacity=".08"/></pattern>
    </defs>
    <rect width="1280" height="720" fill="url(#g)"/><rect width="1280" height="720" fill="url(#p)"/>
    <circle cx="640" cy="245" r="92" fill="none" stroke="${accent}" stroke-width="14" opacity=".9"/>
    <path d="M640 180c-38 0-68 29-68 66 0 51 68 126 68 126s68-75 68-126c0-37-30-66-68-66zm0 91a27 27 0 1 1 0-54 27 27 0 0 1 0 54z" fill="${accent}"/>
    <text x="640" y="470" fill="white" text-anchor="middle" font-family="Microsoft YaHei, PingFang SC, sans-serif" font-size="58" font-weight="700">${name}</text>
    <text x="640" y="535" fill="white" opacity=".72" text-anchor="middle" font-family="Microsoft YaHei, PingFang SC, sans-serif" font-size="30">${label} · 暂无可信实景图</text>
  </svg>`
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`
}

const isTraceableImage = (url) => /(?:upload\.wikimedia\.org\/wikipedia\/commons|commons\.wikimedia\.org\/wiki\/Special:Redirect\/file)/i.test(url || '')

const database = JSON.parse(await fs.readFile(databasePath, 'utf8'))
const report = { verified: 0, placeholders: 0, collections: {} }

for (const collectionName of ['spots', 'hotels', 'restaurants']) {
  let verified = 0
  let placeholders = 0
  for (const poi of database[collectionName] || []) {
    const traceableImages = [...new Set((poi.images || []).filter(isTraceableImage))]
    if (traceableImages.length > 0) {
      poi.images = traceableImages
      poi.imageVerified = true
      poi.imagePlaceholder = false
      verified += 1
    } else {
      poi.images = [createPlacePlaceholder(poi)]
      poi.imageVerified = false
      poi.imagePlaceholder = true
      placeholders += 1
    }
  }
  report.collections[collectionName] = { verified, placeholders }
  report.verified += verified
  report.placeholders += placeholders
}

database.dataMetadata = {
  ...(database.dataMetadata || {}),
  lastPoiImageAudit: new Date().toISOString(),
  poiImagePolicy: '仅展示可追溯到 Wikimedia Commons 的实景图；其余使用带地点名称的专属占位图。',
}

await fs.writeFile(databasePath, `${JSON.stringify(database, null, 2)}\n`, 'utf8')
console.log(JSON.stringify({ databasePath, ...report }, null, 2))
