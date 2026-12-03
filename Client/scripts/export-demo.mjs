// Run explicitly against the local API; never runs during build or deployment.
import { mkdir, writeFile } from 'node:fs/promises'

const origin = new URL(process.argv[2] ?? 'http://localhost:5157')
if (!['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname)) {
  throw new Error('Export only from a local API.')
}
async function read(path) {
  const response = await fetch(new URL(path, origin))
  if (!response.ok) throw new Error(`Export failed: ${response.status}`)
  const data = await response.json()
  if (!Array.isArray(data)) throw new Error('Expected an array')
  return data
}
const privateKeys = new Set([
  'info',
  'userId',
  'createdAt',
  'updatedAt',
  'fetchedAt',
  'deletionToken',
  'tmdbMetadataId',
  'igdbMetadataId',
  'bggMetadataId',
])
function sanitize(value) {
  if (Array.isArray(value)) return value.map(sanitize)
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        key,
        privateKeys.has(key) ? null : sanitize(entry),
      ]),
    )
  }
  return value
}
const collection = sanitize(await read('/api/collection'))
const history = (await read('/api/version-history')).map((entry) => ({
  id: entry.id,
  versionNumber: entry.versionNumber,
  description: entry.description,
  createdAt: entry.createdAt,
  userId: null,
}))
const destination = new URL('../src/demo/', import.meta.url)
await mkdir(destination, { recursive: true })
await writeFile(new URL('collection.json', destination), JSON.stringify(collection, null, 2) + '\n')
await writeFile(
  new URL('version-history.json', destination),
  JSON.stringify(history, null, 2) + '\n',
)
console.log(
  `Exported ${collection.length} items and ${history.length} version history entries. Private notes and ownership timestamps omitted.`,
)
