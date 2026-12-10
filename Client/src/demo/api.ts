import seedCollection from './collection.json'
import seedHistory from './version-history.json'
import seedWishlist from './wishlist.json'
import seedLoans from './loans.json'
import { emptyBook } from '../models/books'
import { emptyMusic } from '../models/music'
import { featureRequest, validFormat } from './features'
import type { WishlistEntry } from '../models/wishlist'
import { physicalVersions, type LoanEntry } from '../models/loans'
import { validVersionNumber, compareVersionNumbers } from '../models/versionNumbers'
import {
  availableGroups,
  selectGroup,
  applyGroups,
  DemoValidationError,
  type DemoGroup,
} from './groups'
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
  groups: DemoGroup[]
  undo: UndoEntry[]
  wishlist: WishlistEntry[]
  loans: LoanEntry[]
  historyUndo: { token: string; entry: VersionEntry; expiresAt: number }[]
}
interface UndoEntry {
  token: string
  itemId: number
  item?: CollectionItem
  version?: CollectionVersion
  expiresAt: number
}
type StoragePort = Pick<Storage, 'getItem' | 'setItem'>
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value))
const initialState = (): State => ({
  collection: clone(seedCollection) as unknown as CollectionItem[],
  history: clone(seedHistory),
  groups: [],
  undo: [],
  wishlist: clone(seedWishlist) as unknown as WishlistEntry[],
  loans: clone(seedLoans),
  historyUndo: [],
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
  if (a.mediaType === 5) {
    if (a.music?.discogsId && b.music?.discogsId) return a.music.discogsId === b.music.discogsId
    if (normalize(a.music?.artist ?? '') !== normalize(b.music?.artist ?? '')) return false
  }
  if (a.mediaType === 6) {
    if (a.book?.googlebooksId && a.book.googlebooksId === b.book?.googlebooksId) return true
    if (a.book?.isbn.some((isbn) => b.book?.isbn.includes(isbn))) return true
    if (
      a.book?.authors.length &&
      b.book?.authors.length &&
      !a.book.authors.some((author) => b.book!.authors.map(normalize).includes(normalize(author)))
    )
      return false
  }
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
          return {
            ...state,
            groups: state.groups ?? [],
            undo: state.undo ?? [],
            wishlist: state.wishlist ?? [],
            loans: state.loans ?? [],
            historyUndo: state.historyUndo ?? [],
          }
      }
    } catch {
      /* Corrupt or inaccessible storage starts from the sample. */
    }
    return clone(memory)
  }
  function save(state: State) {
    state.undo = state.undo.filter((entry) => entry.expiresAt > Date.now())
    state.historyUndo = state.historyUndo.filter((entry) => entry.expiresAt > Date.now())
    // A quota error must fail the operation instead of displaying a false success.
    storage?.setItem(demoStorageKey, JSON.stringify(state))
    memory = clone(state)
  }
  async function request(url: string, options: RequestInit = {}): Promise<Response> {
    if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    const method = options.method?.toUpperCase() ?? 'GET'
    const address = new URL(url, 'https://demo.invalid')
    const path = address.pathname
    const state = read()
    try {
      const feature = featureRequest(
        path,
        method,
        options,
        state,
        () => save(state),
        sameItem,
        sameVersion,
      )
      if (feature) return feature
      const historyAction = /^\/api\/version-history\/(\d+)\/(undo-delete|finalize-delete)$/.exec(
        path,
      )
      if (historyAction && method === 'POST') {
        const { token } = JSON.parse(String(options.body))
        const pending = state.historyUndo.find(
          (entry) =>
            entry.entry.id === Number(historyAction[1]) &&
            entry.token === token &&
            entry.expiresAt > Date.now(),
        )
        if (historyAction[2] === 'finalize-delete') {
          state.historyUndo = state.historyUndo.filter((entry) => entry !== pending)
          save(state)
          return new Response(null, { status: 204 })
        }
        if (!pending) return json({}, 404)
        if (
          state.history.some(
            (entry) =>
              entry.id === pending.entry.id ||
              compareVersionNumbers(entry.versionNumber, pending.entry.versionNumber) === 0,
          )
        )
          return json({ code: 'version_undo_conflict' }, 409)
        state.history.unshift(pending.entry)
        state.history.sort((a, b) => b.id - a.id)
        state.historyUndo = state.historyUndo.filter((entry) => entry !== pending)
        save(state)
        return json(pending.entry)
      }
      if (path === '/api/tmdb/details' && method === 'GET') {
        const id = Number(address.searchParams.get('tmdbId')),
          type = Number(address.searchParams.get('mediaType'))
        const item = state.collection.find((item) => item.tmdbId === id && item.mediaType === type)
        const member = state.collection
          .filter((item) => item.mediaType === type)
          .flatMap((item) => item.collectionContents ?? [])
          .find((member) => member.tmdbId === id)
        const metadata = item?.sourceMetadata ?? member?.sourceMetadata
        return metadata
          ? json({
              ...metadata,
              tmdbId: id,
              mediaType: type,
              title: metadata.title,
              posterPath: item?.posterPath ?? member?.posterPath,
            })
          : json({}, 404)
      }
      if (method === 'GET' && path === '/api/catalog-groups')
        return json(availableGroups(state, Number(address.searchParams.get('mediaType'))))
      if (method === 'GET' && path === '/api/tv-franchises') return json(availableGroups(state, 2))
      const undoMatch =
        /^\/api\/collection\/(\d+)(\/versions)?\/(undo-delete|finalize-delete)$/.exec(path)
      if (undoMatch && method === 'POST') {
        const id = Number(undoMatch[1])
        const { token } = JSON.parse(String(options.body))
        const entry = state.undo.find(
          (entry) =>
            entry.token === token &&
            entry.itemId === id &&
            !!entry.version === !!undoMatch[2] &&
            entry.expiresAt > Date.now(),
        )
        if (undoMatch[3] === 'finalize-delete') {
          state.undo = state.undo.filter((value) => value !== entry)
          save(state)
          return new Response(null, { status: 204 })
        }
        if (!entry) return json({}, 404)
        let restored: CollectionItem
        if (entry.item) {
          if (
            state.collection.some(
              (item) =>
                item.id === id ||
                (sameItem(item, entry.item!) &&
                  itemVersions(item).some((a) =>
                    itemVersions(entry.item!).some((b) => sameVersion(item.mediaType, a, b)),
                  )),
            )
          )
            return json({}, 409)
          restored = entry.item
          state.collection.push(restored)
          state.collection.sort((a, b) => b.id - a.id)
        } else {
          const item = state.collection.find((item) => item.id === id)
          if (!item || !entry.version) return json({}, 404)
          if (
            itemVersions(item).some((version) =>
              sameVersion(item.mediaType, version, entry.version!),
            )
          )
            return json({}, 409)
          item.versions = [
            ...itemVersions(item),
            {
              ...entry.version,
              id: Math.max(0, ...itemVersions(item).map((version) => version.id)) + 1,
            },
          ]
          restored = item
        }
        state.undo = state.undo.filter((value) => value !== entry)
        save(state)
        return json(responseItem(restored))
      }
      const linkMatch = /^\/api\/collection\/(\d+)\/catalog-groups$/.exec(path)
      if (linkMatch && method === 'POST') {
        const item = state.collection.find((item) => item.id === Number(linkMatch[1]))
        if (!item) return json({}, 404)
        if (![1, 3, 6].includes(item.mediaType)) return json({}, 400)
        const group = selectGroup(state, item.mediaType, JSON.parse(String(options.body)))
        const existing = item.manualGroups ?? []
        item.manualGroups = [
          ...new Map(
            [...existing, group].map((group) => [`${group.source}:${group.id}`, group]),
          ).values(),
        ]
        if (item.manualGroups.length > 20) return json({}, 400)
        save(state)
        return json(responseItem(item))
      }
      const match =
        /^\/api\/(collection|version-history)(?:\/(\d+))?(?:\/versions(?:\/(\d+))?)?$/.exec(path)
      if (!match) return json({ code: 'demo_unavailable' }, 501)
      const [, resource, itemId, versionId] = match
      const id = Number(itemId)
      if (resource === 'version-history') {
        if (method === 'GET') return json(state.history)
        const index = state.history.findIndex((entry) => entry.id === id)
        if (method !== 'POST' && index < 0) return json({}, 404)
        if (method === 'DELETE') {
          const entry = state.history.splice(index, 1)[0]!
          if (address.searchParams.get('undo') === 'true') {
            const undoToken = crypto.randomUUID()
            state.historyUndo.push({ token: undoToken, entry, expiresAt: Date.now() + 86400000 })
            save(state)
            return json({ undoToken })
          }
          save(state)
          return new Response(null, { status: 204 })
        }
        if (!['POST', 'PUT'].includes(method)) return json({}, 405)
        const input = JSON.parse(String(options.body))
        if (!input.versionNumber?.trim() || !input.description?.trim()) return json({}, 400)
        if (!validVersionNumber(input.versionNumber)) return json({ code: 'version_invalid' }, 400)
        if (
          state.history.some(
            (entry) =>
              entry.id !== id &&
              compareVersionNumbers(entry.versionNumber, input.versionNumber) === 0,
          )
        )
          return json({ code: 'version_exists' }, 409)
        const latest = state.history
          .map((entry) => entry.versionNumber)
          .filter(validVersionNumber)
          .sort(compareVersionNumbers)
          .pop()
        if (method === 'POST' && latest && compareVersionNumbers(input.versionNumber, latest) <= 0)
          return json({ code: 'version_not_newer', currentVersion: latest }, 409)
        const entry: VersionEntry = {
          id:
            method === 'POST'
              ? Math.max(
                  0,
                  ...state.history.map((entry) => entry.id),
                  ...state.historyUndo.map((entry) => entry.entry.id),
                ) + 1
              : id,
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
      if (method === 'GET')
        return json(
          state.collection.map((item) => ({
            ...responseItem(item),
            loans: state.loans.filter((loan) => loan.collectionItemId === item.id),
          })),
        )
      const index = state.collection.findIndex((item) => item.id === id)
      const existing = state.collection[index]
      if (method !== 'POST' && !existing) return json({}, 404)
      if (method === 'DELETE') {
        if (
          state.loans.some(
            (loan) =>
              loan.collectionItemId === id &&
              (versionId === undefined || loan.versionId === Number(versionId)),
          )
        )
          return json({ code: 'loan_active' }, 409)
        let undoEntry: UndoEntry | undefined
        if (address.searchParams.get('undo') === 'true')
          undoEntry = {
            token: crypto.randomUUID(),
            itemId: id,
            expiresAt: Date.now() + 86400000,
            ...(versionId === undefined ? { item: clone(existing!) } : {}),
          }
        if (versionId !== undefined && existing) {
          const versions = itemVersions(existing)
          const version = versions.find((entry) => entry.id === Number(versionId))
          if (!version) return json({}, 404)
          const token = responseItem(existing).versions!.find(
            (entry) => entry.id === version.id,
          )!.deletionToken
          if (new Headers(options.headers).get('If-Match') !== `"${token}"`) return json({}, 412)
          if (versions.length === 1) return json({ code: 'collection_last_version' }, 409)
          if (undoEntry) undoEntry.version = clone(version)
          existing.versions = versions.filter((entry) => entry.id !== version.id)
          if (version.id === 0) {
            const promoted = existing.versions[0]!.id
            for (const loan of state.loans.filter(
              (loan) => loan.collectionItemId === id && loan.versionId === promoted,
            ))
              loan.versionId = 0
            existing.versions[0]!.id = 0
          }
          synchronize(existing)
        } else state.collection.splice(index, 1)
        if (undoEntry) state.undo.push(undoEntry)
        save(state)
        if (undoEntry)
          return json(
            versionId !== undefined
              ? { item: responseItem(existing!), undoToken: undoEntry.token }
              : { undoToken: undoEntry.token },
          )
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
        ![1, 2, 3, 4, 5, 6].includes(Number(input.mediaType))
      )
        return json({}, 400)
      const type = Number(input.mediaType)
      if (
        !validFormat(
          type,
          type === 3 ? null : Number(input.mediaFormat),
          type === 3 ? Number(input.platform) : null,
        )
      )
        return json({}, 400)
      if (input.wishlistId && !state.wishlist.some((wish) => wish.id === input.wishlistId))
        return json({}, 404)
      const finishWish = () => {
        if (input.wishlistId)
          state.wishlist = state.wishlist.filter((wish) => wish.id !== input.wishlistId)
      }
      if (path.endsWith('/versions') && method === 'POST') {
        if (!existing) return json({}, 404)
        if (type !== existing.mediaType || ![1, 2, 3, 6].includes(type)) return json({}, 400)
        const version = versionOf(
          {
            ...existing,
            mediaFormat: type === 3 ? null : Number(input.mediaFormat),
            platform: type === 3 ? Number(input.platform) : null,
            store: type === 3 && !input.isPhysical ? ((input.store as number) ?? null) : null,
            isPhysical: type === 3 ? !!input.isPhysical : null,
            isCompleteBox: type === 2 && !existing.isCollection && !!input.isCompleteBox,
            ownedSeasons:
              type === 2 && !existing.isCollection
                ? ((input.ownedSeasons as CollectionItem['ownedSeasons']) ?? [])
                : [],
            info: typeof input.info === 'string' ? input.info.trim() || null : null,
          },
          Math.max(0, ...itemVersions(existing).map((version) => version.id)) + 1,
        )
        if (itemVersions(existing).some((other) => sameVersion(type, other, version)))
          return json(
            { code: 'collection_duplicate', name: existing.name, existingItemId: id },
            409,
          )
        existing.versions = [...itemVersions(existing), version]
        finishWish()
        save(state)
        return json({ ...responseItem(existing), versionAdded: true }, 201)
      }
      const item: CollectionItem = {
        ...existing,
        id:
          existing?.id ??
          Math.max(
            0,
            ...state.collection.map((entry) => entry.id),
            ...state.undo.map((entry) => entry.itemId),
          ) + 1,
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
        createdAt: existing ? existing.createdAt : new Date().toISOString(),
        music:
          type === 5
            ? { ...emptyMusic(), ...existing?.music, ...(input.music as CollectionItem['music']) }
            : null,
        book:
          type === 6
            ? { ...emptyBook(), ...existing?.book, ...(input.book as CollectionItem['book']) }
            : null,
      }
      if (
        input.userRating !== undefined &&
        input.userRating !== null &&
        (typeof input.userRating !== 'number' || input.userRating < 0 || input.userRating > 5)
      )
        return json({}, 400)
      if (input.clearUserRating) item.userRating = null
      else if (typeof input.userRating === 'number') item.userRating = input.userRating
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
      applyGroups(state, item, input)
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
      if (
        existing &&
        state.loans.some(
          (loan) =>
            loan.collectionItemId === id &&
            (!physicalVersions(item).some((version) => version.id === loan.versionId) ||
              item.mediaType !== existing.mediaType ||
              itemVersions(item).find((version) => version.id === loan.versionId)?.mediaFormat !==
                itemVersions(existing).find((version) => version.id === loan.versionId)
                  ?.mediaFormat ||
              itemVersions(item).find((version) => version.id === loan.versionId)?.platform !==
                itemVersions(existing).find((version) => version.id === loan.versionId)?.platform),
        )
      )
        return json({ code: 'loan_active' }, 409)
      const duplicate = state.collection.find(
        (other) =>
          other.id !== item.id &&
          sameItem(other, item) &&
          (![4, 5].includes(type) ||
            (type === 5 && !!item.music?.discogsId && !!other.music?.discogsId) ||
            itemVersions(other).some((version) => sameVersion(type, version, edited))),
      )
      if (duplicate) {
        if (
          method === 'PUT' ||
          type === 4 ||
          type === 5 ||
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
        if (duplicate.userRating == null) duplicate.userRating = item.userRating
        duplicate.manualGroups = [
          ...new Map(
            [...(duplicate.manualGroups ?? []), ...(item.manualGroups ?? [])].map((group) => [
              `${group.source}:${group.id}`,
              group,
            ]),
          ).values(),
        ]
        finishWish()
        save(state)
        return json({ ...responseItem(duplicate), versionAdded: true }, 201)
      }
      if (method === 'POST') state.collection.unshift(item)
      else state.collection[index] = item
      finishWish()
      save(state)
      return json(responseItem(item), method === 'POST' ? 201 : 200)
    } catch (error) {
      if (error instanceof DemoValidationError) return json({ code: 'demo_validation' }, 400)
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
