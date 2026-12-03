import seedCollection from './collection.json'
import seedHistory from './version-history.json'
import {
  itemVersions,
  versionFormats,
  type CollectionItem,
  type CollectionVersion,
} from '../models/collection'

export const demoStorageKey = 'mmc-public-demo-v1'
interface VersionEntry {
  id: number
  versionNumber: string
  description: string
  createdAt: string
  userId: string | null
}
interface State {
  collection: CollectionItem[]
  history: VersionEntry[]
}
type StoragePort = Pick<Storage, 'getItem' | 'setItem'>
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value))
const initialState = (): State => ({
  collection: clone(seedCollection) as unknown as CollectionItem[],
  history: clone(seedHistory),
})
const json = (value: unknown, status = 200) => Response.json(value, { status })
const normalize = (name: string) => name.normalize('NFKC').trim().replace(/\s+/g, ' ').toUpperCase()
function names(item: CollectionItem) {
  return [
    item.name,
    item.sourceMetadata?.title,
    item.sourceMetadata?.originalTitle,
    ...Object.values(item.localizedTitles ?? {}),
  ]
    .filter((name): name is string => !!name)
    .map(normalize)
}
function sameItem(a: CollectionItem, b: CollectionItem) {
  if (a.mediaType !== b.mediaType || !!a.isCollection !== !!b.isCollection) return false
  if (a.isCollection) {
    const members = (item: CollectionItem) =>
      item.collectionContents
        ?.map((entry) => (entry.tmdbId ? `id:${entry.tmdbId}` : normalize(entry.name)))
        .sort()
        .join('|')
    return !!members(a) && members(a) === members(b)
  }
  if (a.tmdbId && b.tmdbId) return a.tmdbId === b.tmdbId
  if (a.igdbId && b.igdbId) return a.igdbId === b.igdbId
  if (a.bggId && b.bggId) return a.bggId === b.bggId
  return names(a).some((name) => names(b).includes(name))
}
function sameVersion(type: number, a: CollectionVersion, b: CollectionVersion) {
  return type === 3
    ? a.platform === b.platform
    : versionFormats(a).some((format) => versionFormats(b).includes(format))
}
function versionOf(item: CollectionItem, id: number): CollectionVersion {
  return {
    id,
    mediaFormat: item.mediaFormat,
    platform: item.platform ?? null,
    store: item.store ?? null,
    isPhysical: item.isPhysical ?? null,
    isCompleteBox: item.isCompleteBox ?? false,
    ownedSeasons: item.ownedSeasons ?? [],
    info: item.info,
  }
}
function synchronize(item: CollectionItem) {
  const first = item.versions?.[0]
  if (first) {
    const { id: _id, deletionToken: _token, ...fields } = versionOf({ ...item, ...first }, first.id)
    Object.assign(item, fields)
  }
}
function responseItem(item: CollectionItem) {
  const result = clone(item)
  result.versions = itemVersions(result).map((version) => ({
    ...version,
    deletionToken: encodeURIComponent(
      JSON.stringify(versionOf({ ...result, ...version }, version.id)),
    ),
  }))
  return result
}

// Every request reads this browser's storage. No API request reaches the network.
export function createDemoApi(storage?: StoragePort) {
  let memory = initialState()
  function read(): State {
    try {
      const saved = storage?.getItem(demoStorageKey)
      if (saved) {
        const state = JSON.parse(saved) as State
        if (
          Array.isArray(state.collection) &&
          Array.isArray(state.history) &&
          state.collection.every(
            (item) => Number.isSafeInteger(item.id) && typeof item.name === 'string',
          ) &&
          state.history.every(
            (entry) =>
              typeof entry.versionNumber === 'string' && typeof entry.description === 'string',
          )
        )
          return state
      }
    } catch {
      /* Corrupt or inaccessible storage starts from the sample. */
    }
    return clone(memory)
  }
  function save(state: State) {
    // A quota error must fail the operation instead of displaying a false success.
    storage?.setItem(demoStorageKey, JSON.stringify(state))
    memory = clone(state)
  }
  async function request(url: string, options: RequestInit = {}): Promise<Response> {
    if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    const method = options.method?.toUpperCase() ?? 'GET'
    const match = /^\/api\/(collection|version-history)(?:\/(\d+))?(?:\/versions\/(\d+))?$/.exec(
      url,
    )
    if (!match) return json({ code: 'demo_unavailable' }, 501)
    const [, resource, itemId, versionId] = match
    const state = read()
    const id = Number(itemId)
    try {
      if (resource === 'version-history') {
        if (method === 'GET') return json(state.history)
        const index = state.history.findIndex((entry) => entry.id === id)
        if (method !== 'POST' && index < 0) return json({}, 404)
        if (method === 'DELETE') {
          state.history.splice(index, 1)
          save(state)
          return new Response(null, { status: 204 })
        }
        if (!['POST', 'PUT'].includes(method)) return json({}, 405)
        const input = JSON.parse(String(options.body))
        if (!input.versionNumber?.trim() || !input.description?.trim()) return json({}, 400)
        if (
          state.history.some(
            (entry) => entry.id !== id && entry.versionNumber === input.versionNumber.trim(),
          )
        )
          return json({}, 409)
        const entry: VersionEntry = {
          id: method === 'POST' ? Math.max(0, ...state.history.map((entry) => entry.id)) + 1 : id,
          versionNumber: input.versionNumber.trim(),
          description: input.description.trim(),
          createdAt: method === 'POST' ? new Date().toISOString() : state.history[index]!.createdAt,
          userId: null,
        }
        if (method === 'POST') state.history.unshift(entry)
        else state.history[index] = entry
        save(state)
        return json(entry, method === 'POST' ? 201 : 200)
      }
      if (method === 'GET') return json(state.collection.map(responseItem))
      const index = state.collection.findIndex((item) => item.id === id)
      const existing = state.collection[index]
      if (method !== 'POST' && !existing) return json({}, 404)
      if (method === 'DELETE') {
        if (versionId !== undefined && existing) {
          const versions = itemVersions(existing)
          const version = versions.find((entry) => entry.id === Number(versionId))
          if (!version) return json({}, 404)
          const token = responseItem(existing).versions!.find(
            (entry) => entry.id === version.id,
          )!.deletionToken
          if (new Headers(options.headers).get('If-Match') !== `"${token}"`) return json({}, 412)
          if (versions.length === 1) return json({ code: 'collection_last_version' }, 409)
          existing.versions = versions.filter((entry) => entry.id !== version.id)
          if (version.id === 0) existing.versions[0]!.id = 0
          synchronize(existing)
        } else state.collection.splice(index, 1)
        save(state)
        return versionId !== undefined
          ? json(responseItem(existing!))
          : new Response(null, { status: 204 })
      }
      if (!['POST', 'PUT'].includes(method)) return json({}, 405)
      const raw = JSON.parse(String(options.body)) as Record<string, unknown>
      const input = Object.fromEntries(
        Object.entries(raw).map(([key, value]) => [key[0]!.toLowerCase() + key.slice(1), value]),
      )
      if (
        typeof input.name !== 'string' ||
        !input.name.trim() ||
        input.name.length > 300 ||
        ![1, 2, 3, 4].includes(Number(input.mediaType))
      )
        return json({}, 400)
      const type = Number(input.mediaType)
      const item: CollectionItem = {
        ...existing,
        id: existing?.id ?? Math.max(0, ...state.collection.map((entry) => entry.id)) + 1,
        name: input.name.trim(),
        mediaType: type,
        mediaFormat: type === 3 ? null : Number(input.mediaFormat),
        info: typeof input.info === 'string' ? input.info.trim() || null : null,
        platform: type === 3 ? Number(input.platform) : null,
        store: type === 3 && !input.isPhysical ? ((input.store as number) ?? null) : null,
        isPhysical: type === 3 ? !!input.isPhysical : null,
        isCompleteBox: type === 2 && !input.isCollection && !!input.isCompleteBox,
        ownedSeasons:
          type === 2 && !input.isCollection
            ? ((input.ownedSeasons as CollectionItem['ownedSeasons']) ?? [])
            : [],
        isCollection: (type === 1 || type === 2) && !!input.isCollection,
        boardGameKind: type === 4 ? Number(input.boardGameKind ?? 1) : null,
        baseGames: type === 4 ? ((input.baseGames as CollectionItem['baseGames']) ?? []) : [],
        userId: null,
        updatedAt: existing ? new Date().toISOString() : null,
        createdAt: existing?.createdAt ?? new Date().toISOString(),
      }
      if (type !== existing?.mediaType) {
        Object.assign(item, {
          tmdbId: null,
          igdbId: null,
          bggId: null,
          posterPath: null,
          coverImageId: null,
          bggImageUrl: null,
          sourceMetadata: null,
          localizedTitles: null,
        })
      }
      if (!existing || (item.name !== existing.name && input.nameWasEdited !== false))
        item.isNameCustom = true
      if (existing && input.nameWasEdited === false) item.name = existing.name
      // Reuse exported metadata for box members, without contacting TMDB.
      item.collectionContents =
        item.isCollection && Array.isArray(input.collectionContents)
          ? input.collectionContents.map((entry: Record<string, unknown>) => {
              const memberId = entry.TmdbId ?? entry.tmdbId
              return {
                ...existing?.collectionContents?.find(
                  (member) => member.tmdbId === memberId && memberId != null,
                ),
                name: String(entry.Name ?? entry.name ?? '').trim(),
                tmdbId: (memberId as number) ?? null,
              }
            })
          : []
      if (item.isCollection && input.coverTmdbId) {
        const cover = item.collectionContents.find((entry) => entry.tmdbId === input.coverTmdbId)
        if (cover)
          Object.assign(item, {
            tmdbId: cover.tmdbId,
            posterPath: cover.posterPath,
            sourceMetadata: cover.sourceMetadata,
          })
      }
      const selectedVersion = Number(input.versionId ?? 0)
      if (existing && !itemVersions(existing).some((entry) => entry.id === selectedVersion))
        return json({}, 404)
      const edited = versionOf(item, selectedVersion)
      if (
        existing &&
        itemVersions(existing).some(
          (version) => version.id !== selectedVersion && sameVersion(type, version, edited),
        )
      )
        return json(
          { code: 'collection_duplicate', name: existing.name, existingItemId: existing.id },
          409,
        )
      item.versions = existing
        ? itemVersions(existing).map((version) =>
            version.id === selectedVersion ? edited : version,
          )
        : [edited]
      synchronize(item)
      const duplicate = state.collection.find(
        (other) => other.id !== item.id && sameItem(other, item),
      )
      if (duplicate) {
        if (
          method === 'PUT' ||
          type === 4 ||
          itemVersions(duplicate).some((version) => sameVersion(type, version, edited))
        )
          return json(
            { code: 'collection_duplicate', name: duplicate.name, existingItemId: duplicate.id },
            409,
          )
        duplicate.versions = [
          ...itemVersions(duplicate),
          {
            ...edited,
            id: Math.max(0, ...itemVersions(duplicate).map((version) => version.id)) + 1,
          },
        ]
        save(state)
        return json({ ...responseItem(duplicate), versionAdded: true }, 201)
      }
      if (method === 'POST') state.collection.unshift(item)
      else state.collection[index] = item
      save(state)
      return json(responseItem(item), method === 'POST' ? 201 : 200)
    } catch {
      return json({ code: 'demo_storage_or_input_error' }, 503)
    }
  }
  return { request, reset: () => save(initialState()) }
}

let browserStorage: StoragePort | undefined
try {
  browserStorage = window.localStorage
} catch {
  /* Session-only when storage is disabled. */
}
export const demoApi = createDemoApi(browserStorage)
