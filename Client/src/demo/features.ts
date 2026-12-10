import { itemVersions, type CollectionItem, type CollectionVersion } from '../models/collection'
import { physicalVersions, type LoanEntry } from '../models/loans'
import type { WishlistEntry } from '../models/wishlist'

export interface FeatureState {
  collection: CollectionItem[]
  wishlist: WishlistEntry[]
  loans: LoanEntry[]
}
export function validFormat(type: number, format: number | null, platform?: number | null) {
  if (type === 3)
    return format === null && !!platform && ((platform >= 1 && platform <= 26) || platform === 99)
  const formats: Record<number, number[]> = {
    1: [1, 2, 3, 6, 99],
    2: [1, 2, 3, 6, 99],
    4: [4, 5, 99],
    5: [7, 8, 9, 10, 99],
    6: [11, 12, 13, 14, 99],
  }
  return !platform && formats[type]?.includes(format ?? 0)
}
const json = (value: unknown, status = 200) => Response.json(value, { status })
export function featureRequest(
  path: string,
  method: string,
  options: RequestInit,
  state: FeatureState,
  save: () => void,
  sameItem: (a: CollectionItem, b: CollectionItem) => boolean,
  sameVersion: (type: number, a: CollectionVersion, b: CollectionVersion) => boolean,
): Response | undefined {
  const loanRoute = /^\/api\/loans(?:\/(\d+)\/return)?$/.exec(path)
  if (loanRoute) {
    if (method === 'GET') return json(state.loans)
    if (method !== 'POST') return json({}, 405)
    if (loanRoute[1]) {
      const index = state.loans.findIndex((loan) => loan.id === Number(loanRoute[1]))
      if (index < 0) return json({}, 404)
      state.loans.splice(index, 1)
      save()
      return new Response(null, { status: 204 })
    }
    const input = JSON.parse(String(options.body))
    const item = state.collection.find((item) => item.id === input.collectionItemId)
    if (!item || !itemVersions(item).some((version) => version.id === input.versionId))
      return json({ code: 'loan_item_unavailable' }, 409)
    if (!physicalVersions(item).some((version) => version.id === input.versionId))
      return json({ code: 'loan_physical_only' }, 409)
    if (
      state.loans.some(
        (loan) => loan.collectionItemId === item.id && loan.versionId === input.versionId,
      )
    )
      return json({ code: 'loan_already_lent' }, 409)
    if (
      typeof input.borrower !== 'string' ||
      !input.borrower.trim() ||
      input.borrower.trim().length > 200
    )
      return json({ code: 'loan_borrower_required' }, 400)
    const loan: LoanEntry = {
      id: Math.max(0, ...state.loans.map((loan) => loan.id)) + 1,
      collectionItemId: item.id,
      versionId: input.versionId,
      borrower: input.borrower.trim(),
      createdAt: new Date().toISOString(),
    }
    state.loans.unshift(loan)
    save()
    return json(loan, 201)
  }
  const wishRoute = /^\/api\/wishlist(?:\/(\d+))?$/.exec(path)
  if (!wishRoute) return undefined
  if (method === 'GET') return json(state.wishlist)
  const id = Number(wishRoute[1])
  const index = state.wishlist.findIndex((wish) => wish.id === id)
  if (method !== 'POST' && index < 0) return json({}, 404)
  if (method === 'DELETE') {
    state.wishlist.splice(index, 1)
    save()
    return new Response(null, { status: 204 })
  }
  if (!['POST', 'PUT'].includes(method)) return json({}, 405)
  const input = JSON.parse(String(options.body))
  if (
    typeof input.name !== 'string' ||
    !input.name.trim() ||
    input.name.length > 300 ||
    !validFormat(input.mediaType, input.mediaFormat, input.platform)
  )
    return json({}, 400)
  // Online imports are disabled. Keep manually entered wishes fully functional.
  if (input.source) return json({ code: 'demo_unavailable' }, 501)
  const wish: WishlistEntry = {
    id: method === 'POST' ? Math.max(0, ...state.wishlist.map((wish) => wish.id)) + 1 : id,
    name: input.name.trim(),
    mediaType: input.mediaType,
    mediaFormat: input.mediaFormat ?? null,
    platform: input.platform ?? null,
    info: input.info?.trim() || null,
    source: null,
    metadata: null,
  }
  const identity = (entry: WishlistEntry): CollectionItem => ({
    ...entry,
    id: -entry.id,
    isNameCustom: true,
  })
  const version = itemVersions(identity(wish))[0]!
  if (
    state.wishlist.some(
      (other) =>
        other.id !== id &&
        sameItem(identity(wish), identity(other)) &&
        sameVersion(wish.mediaType, version, itemVersions(identity(other))[0]!),
    )
  )
    return json({ code: 'duplicate' }, 409)
  const owned = state.collection.filter((item) => sameItem(identity(wish), item))
  if (
    owned.some((item) =>
      itemVersions(item).some((other) => sameVersion(wish.mediaType, version, other)),
    )
  )
    return json({ code: 'alreadyOwned' }, 409)
  if (method === 'POST') state.wishlist.unshift(wish)
  else state.wishlist[index] = wish
  save()
  return json({ ...wish, alreadyInCollection: owned.length > 0 }, method === 'POST' ? 201 : 200)
}
