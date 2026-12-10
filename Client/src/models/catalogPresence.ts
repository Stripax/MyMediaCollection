import type { CollectionItem } from './collection'
import type { WishlistEntry, WishlistMetadata } from './wishlist'

type Identity = {
  mediaType: number
  sourceId?: number | string | null
  names: string[]
  artist?: string
  isbn?: string[]
  authors?: string[]
}
const normalize = (value: string) =>
  value.normalize('NFKC').trim().replace(/\s+/g, ' ').toUpperCase()
function metadataNames(metadata?: WishlistMetadata | null): string[] {
  if (!metadata) return []
  return [
    metadata.title,
    ...('originalTitle' in metadata && metadata.originalTitle ? [metadata.originalTitle] : []),
    ...('localizedTitles' in metadata ? Object.values(metadata.localizedTitles ?? {}) : []),
  ].filter((value): value is string => typeof value === 'string')
}
function resultIdentity(
  result: WishlistMetadata,
  mediaType: number,
  name = result.title,
): Identity {
  return {
    mediaType,
    names: [name, ...metadataNames(result)],
    sourceId:
      'googlebooksId' in result
        ? result.googlebooksId
        : 'tmdbId' in result
          ? result.tmdbId
          : 'igdbId' in result
            ? result.igdbId
            : 'bggId' in result
              ? result.bggId
              : result.discogsId,
    artist: 'artist' in result ? result.artist : undefined,
    isbn: 'googlebooksId' in result ? result.isbn : undefined,
    authors: 'googlebooksId' in result ? result.authors : undefined,
  }
}
function same(first: Identity, second: Identity) {
  if (first.mediaType !== second.mediaType) return false
  if (first.mediaType === 6) {
    if (first.sourceId && first.sourceId === second.sourceId) return true
    if (first.isbn?.some((isbn) => second.isbn?.includes(isbn))) return true
    const names = new Set(first.names.map(normalize))
    return (
      second.names.some((name) => names.has(normalize(name))) &&
      (!first.authors?.length ||
        !second.authors?.length ||
        first.authors.some((author) => second.authors?.map(normalize).includes(normalize(author))))
    )
  }
  if (first.sourceId && second.sourceId) return first.sourceId === second.sourceId
  if (first.mediaType === 5 && normalize(first.artist ?? '') !== normalize(second.artist ?? ''))
    return false
  const names = new Set(first.names.filter(Boolean).map(normalize))
  return second.names.some((name) => !!name && names.has(normalize(name)))
}
function itemIdentity(item: CollectionItem): Identity {
  return {
    mediaType: item.mediaType,
    sourceId:
      item.mediaType === 6
        ? item.book?.googlebooksId
        : item.mediaType === 1 || item.mediaType === 2
          ? item.tmdbId
          : item.mediaType === 3
            ? item.igdbId
            : item.mediaType === 4
              ? item.bggId
              : item.music?.discogsId,
    names: [
      item.name,
      item.sourceMetadata?.title ?? '',
      item.sourceMetadata?.originalTitle ?? '',
      ...Object.values(item.localizedTitles ?? {}),
    ].filter((value): value is string => typeof value === 'string'),
    artist: item.music?.artist,
    isbn: item.book?.isbn,
    authors: item.book?.authors,
  }
}
export function wishlistOwnedItems(wish: WishlistEntry, items: CollectionItem[]) {
  const identity = wish.metadata
    ? resultIdentity(wish.metadata, wish.mediaType, wish.name)
    : { mediaType: wish.mediaType, names: [wish.name] }
  return items.filter((item) => owns(identity, item))
}
function owns(identity: Identity, item: CollectionItem): boolean {
  if (!item.isCollection) return same(identity, itemIdentity(item))
  return (item.collectionContents ?? []).some((member) =>
    same(identity, {
      mediaType: item.mediaType,
      sourceId: member.tmdbId,
      names: [
        member.name,
        member.sourceMetadata?.title ?? '',
        member.sourceMetadata?.originalTitle ?? '',
      ],
    }),
  )
}
export function groupWishlist(entries: WishlistEntry[]): WishlistEntry[][] {
  const groups: WishlistEntry[][] = []
  for (const entry of entries) {
    const identity = entry.metadata
      ? resultIdentity(entry.metadata, entry.mediaType, entry.name)
      : { mediaType: entry.mediaType, names: [entry.name] }
    const group = groups.find((group) => {
      const first = group.find((wish) => wish.metadata) ?? group[0]!
      return same(
        identity,
        first.metadata
          ? resultIdentity(first.metadata, first.mediaType, first.name)
          : { mediaType: first.mediaType, names: [first.name] },
      )
    })
    if (group) group.push(entry)
    else groups.push([entry])
  }
  return groups
}
export function catalogPresence(
  result: WishlistMetadata,
  mediaType: number,
  wishes: WishlistEntry[],
  items: CollectionItem[],
) {
  const identity = resultIdentity(result, mediaType)
  return {
    wished: wishes.some((wish) =>
      same(
        identity,
        wish.metadata
          ? resultIdentity(wish.metadata, wish.mediaType, wish.name)
          : { mediaType: wish.mediaType, names: [wish.name] },
      ),
    ),
    owned: items.some((item) => owns(identity, item)),
  }
}
