import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const serverDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const databasePath = path.resolve(serverDirectory, process.env.INPUT_DB || 'db.enriched.json')
const database = JSON.parse(await fs.readFile(databasePath, 'utf8'))

if (!Array.isArray(database.visitorPhotos)) database.visitorPhotos = []
database.dataMetadata = {
  ...(database.dataMetadata || {}),
  visitorPhotoStorageEnabledAt: new Date().toISOString(),
}

await fs.writeFile(databasePath, `${JSON.stringify(database, null, 2)}\n`, 'utf8')
console.log(JSON.stringify({ databasePath, visitorPhotos: database.visitorPhotos.length }, null, 2))
