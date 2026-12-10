import { bookImage, bookUrl, type BookMetadata } from './books'
import { musicImageUrl, type MusicMetadata } from './music'
import type { TmdbResult } from './tmdb'
import { posterUrl } from './tmdb'
import type { IgdbResult } from './igdb'
import { igdbCoverUrl } from './igdb'
import type { BggResult } from './bgg'
import { bggImageUrl } from './bgg'
import type { CollectionCategory, CollectionItem } from './collection'
import { itemSourceUrl } from './itemSources'
export type WishlistMetadata = TmdbResult | IgdbResult | BggResult | MusicMetadata | BookMetadata
export async function wishlistErrorKey(response: Response): Promise<string> {
  if (response.status === 409) {
    const body = await response.json().catch(() => null)
    if (body?.code === 'duplicate') return 'wishlist.duplicate'
    if (body?.code === 'alreadyOwned') return 'wishlist.alreadyOwned'
  }
  return 'wishlist.error'
}
export interface WishlistEntry {
  id: number
  name: string
  mediaType: number
  mediaFormat: number | null
  platform: number | null
  info: string | null
  source: 'tmdb' | 'igdb' | 'bgg' | 'discogs' | 'googlebooks' | null
  metadata: WishlistMetadata | null
}
export function wishCover(entry: Pick<WishlistEntry, 'metadata'>) {
  const result = entry.metadata
  return !result
    ? null
    : 'googlebooksId' in result
      ? bookImage(result.imageUrl)
      : 'discogsId' in result
        ? musicImageUrl(result.imageUrl)
        : 'tmdbId' in result
          ? posterUrl(result.posterPath)
          : 'igdbId' in result
            ? igdbCoverUrl(result.coverImageId)
            : bggImageUrl(result.imageUrl)
}
export function wishCategory(entry: WishlistEntry): CollectionCategory {
  return (
    (
      {
        1: 'movies',
        2: 'tvSeries',
        3: 'videoGames',
        4: 'boardGames',
        5: 'music',
        6: 'books',
      } as const
    )[entry.mediaType as 1 | 2 | 3 | 4 | 5 | 6] ?? 'all'
  )
}
export function wishSourceUrl(entry: WishlistEntry): string | undefined {
  const metadata = entry.metadata
  if (!metadata) return undefined
  if ('googlebooksId' in metadata) return bookUrl(metadata)
  if (
    'discogsId' in metadata &&
    Number.isSafeInteger(metadata.discogsId) &&
    metadata.discogsId! > 0
  )
    return `https://www.discogs.com/release/${metadata.discogsId}`
  if ('igdbId' in metadata) {
    const url = metadata.sourceUrl
    return url && /^https:\/\/www\.igdb\.com\/games\/[a-zA-Z0-9-]+\/?$/.test(url) ? url : undefined
  }
  return itemSourceUrl({
    ...wishInfoItem(entry),
    tmdbId: 'tmdbId' in metadata ? metadata.tmdbId : undefined,
    bggId: 'bggId' in metadata ? metadata.bggId : undefined,
  })
}
export function wishInfoItem(entry: WishlistEntry): CollectionItem {
  return {
    id: entry.id,
    name: entry.name,
    mediaType: entry.mediaType,
    mediaFormat: entry.mediaFormat,
    platform: entry.platform,
    info: entry.info,
  }
}
