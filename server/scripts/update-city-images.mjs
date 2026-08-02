import fs from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url))
const serverDirectory = path.resolve(scriptDirectory, '..')
const databasePath = path.resolve(serverDirectory, 'db.enriched.json')
const apiBaseUrl = process.env.API_BASE_URL || 'http://localhost:3001'
const shouldDeploy = process.argv.includes('--deploy')

// 首页城市优先使用最具辨识度的地标，不再使用与城市无关的通用风景图。
const preferredLandmarks = {
  beijing: ['故宫博物院', '八达岭长城'],
  shanghai: ['外滩', '东方明珠'],
  chengdu: ['成都大熊猫繁育研究基地', '宽窄巷子'],
  xian: ['秦始皇兵马俑博物馆', '西安城墙'],
  hangzhou: ['西湖', '雷峰塔'],
  chongqing: ['洪崖洞', '长江索道'],
  xiamen: ['鼓浪屿', '南普陀寺'],
  dali: ['大理古城', '洱海'],
  guilin: ['漓江', '象鼻山'],
  sanya: ['亚龙湾', '蜈支洲岛'],
  nanjing: ['中山陵', '夫子庙'],
  suzhou: ['拙政园', '虎丘'],
  qingdao: ['八大关', '五四广场', '崂山'],
  zhangjiajie: ['张家界国家森林公园', '天门山'],
  lijiang: ['丽江古城', '玉龙雪山'],
  huangshan: ['黄山风景区', '黄山'],
  wuhan: ['黄鹤楼', '东湖'],
  harbin: ['冰雪大世界', '圣索菲亚大教堂'],
  guangzhou: ['广州塔', '沙面'],
  shenzhen: ['大梅沙海滨公园', '东部华侨城'],
  changsha: ['橘子洲', '岳麓山'],
  zhengzhou: ['少林寺', '河南博物院'],
  jinan: ['大明湖', '趵突泉'],
  shenyang: ['沈阳故宫', '张氏帅府'],
  dalian: ['老虎滩海洋公园', '棒棰岛', '金石滩'],
  kunming: ['滇池', '石林'],
  guiyang: ['甲秀楼', '青岩古镇'],
  lasa: ['布达拉宫', '大昭寺'],
  lanzhou: ['白塔山公园', '甘肃省博物馆', '五泉山公园'],
  wulumuqi: ['天山天池', '新疆国际大巴扎'],
  luoyang: ['龙门石窟', '白马寺'],
  fuzhou: ['三坊七巷', '鼓山'],
  tianjin: ['天津之眼', '五大道'],
  quanzhou: ['开元寺', '清源山'],
  nanchang: ['南昌之星摩天轮', '江西省博物馆'],
  leshan: ['乐山大佛', '峨眉山'],
  xining: ['塔尔寺', '青海湖'],
}

function firstImage(spot) {
  if (Array.isArray(spot?.images)) return spot.images.find(Boolean)
  return spot?.imageUrl || ''
}

function isUsableImage(url) {
  if (!url || typeof url !== 'string') return false
  return !/\.(svg|tiff?)(?:\?|$)/i.test(url)
}

function toWikimediaThumbnail(url, width = 1280) {
  if (!url.includes('upload.wikimedia.org/wikipedia/commons/') || url.includes('/thumb/')) return url
  if (!isUsableImage(url)) return url

  try {
    const parsed = new URL(url)
    const prefix = '/wikipedia/commons/'
    const relativePath = parsed.pathname.slice(parsed.pathname.indexOf(prefix) + prefix.length)
    const filename = relativePath.split('/').at(-1)
    if (!filename) return url
    parsed.pathname = `${prefix}thumb/${relativePath}/${width}px-${filename}`
    return parsed.toString()
  } catch {
    return url
  }
}

function selectLandmark(cityId, spots) {
  const preferredNames = preferredLandmarks[cityId] || []
  for (const name of preferredNames) {
    const exact = spots.find((spot) => spot.name === name && isUsableImage(firstImage(spot)))
    if (exact) return exact
  }

  return spots.find((spot) => firstImage(spot)?.includes('upload.wikimedia.org') && isUsableImage(firstImage(spot)))
    || spots.find((spot) => isUsableImage(firstImage(spot)))
}

function buildUpdates(database) {
  const spotsByCity = new Map()
  for (const spot of database.spots || []) {
    if (!spotsByCity.has(spot.cityId)) spotsByCity.set(spot.cityId, [])
    spotsByCity.get(spot.cityId).push(spot)
  }

  const updates = []
  for (const city of database.cities || []) {
    const landmark = selectLandmark(city.id, spotsByCity.get(city.id) || [])
    const landmarkImage = firstImage(landmark)
    if (!landmarkImage) continue

    const imageUrl = toWikimediaThumbnail(landmarkImage)
    if (!imageUrl || imageUrl === city.imageUrl) continue

    city.imageUrl = imageUrl
    city.imageAttribution = landmarkImage.includes('upload.wikimedia.org')
      ? `Wikimedia Commons · ${landmark.name}`
      : `城市地标 · ${landmark.name}`
    updates.push({ id: city.id, name: city.name, landmark: landmark.name, imageUrl })
  }
  return updates
}

async function loadJson(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`读取 ${url} 失败：${response.status}`)
  return response.json()
}

async function deployUpdates(updates) {
  let deployed = 0
  for (const update of updates) {
    const response = await fetch(`${apiBaseUrl}/cities/${encodeURIComponent(update.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageUrl: update.imageUrl,
        imageAttribution: update.imageUrl.includes('upload.wikimedia.org')
          ? `Wikimedia Commons · ${update.landmark}`
          : `城市地标 · ${update.landmark}`,
      }),
    })
    if (!response.ok) throw new Error(`更新城市 ${update.name} 失败：${response.status}`)
    deployed += 1
  }
  return deployed
}

if (shouldDeploy) {
  const [cities, spots] = await Promise.all([
    loadJson(`${apiBaseUrl}/cities`),
    loadJson(`${apiBaseUrl}/spots`),
  ])
  const updates = buildUpdates({ cities, spots })
  const deployed = await deployUpdates(updates)
  console.log(JSON.stringify({ mode: 'deploy', updatedCities: deployed, updates }, null, 2))
} else {
  const database = JSON.parse(await fs.readFile(databasePath, 'utf8'))
  const updates = buildUpdates(database)
  await fs.writeFile(databasePath, `${JSON.stringify(database, null, 2)}\n`, 'utf8')
  console.log(JSON.stringify({ mode: 'local', updatedCities: updates.length, databasePath, updates }, null, 2))
}
