import type { CollectionItem } from './collection'

export interface CatalogGroup {
  source: 'TMDB' | 'IGDB' | 'TV' | 'LOCAL'
  id: number
  name: string
}

export type ManualGroupSelection =
  | { source: CatalogGroup['source']; id: number; name?: string }
  | { name: string; source?: never; id?: never }

export interface TvFranchiseSelection {
  id?: number
  name?: string
}

export function catalogGroupKey(group: CatalogGroup) {
  return `${group.source}:${group.id}`
}

export function manualGroupTextKey(mediaType: number | '', key: string) {
  if (mediaType === 1) return `manualFranchises.movie.${key}`
  if (mediaType === 3) return `manualFranchises.game.${key}`
  if (mediaType === 2) return `tvFranchises.${key}`
  if (mediaType === 6) return `manualFranchises.book.${key}`
  return `manualFranchises.${key}`
}

export function itemCatalogGroups(item: CollectionItem): CatalogGroup[] {
  const groups = [
    ...(item.mediaType === 2 && item.tvFranchise ? [item.tvFranchise] : []),
    ...(item.manualGroups ?? []),
    ...(item.sourceMetadata?.groups ?? []),
    ...(item.isCollection
      ? (item.collectionContents?.flatMap((entry) => entry.sourceMetadata?.groups ?? []) ?? [])
      : []),
  ].filter(
    (group) =>
      (item.mediaType === 1 && (group.source === 'TMDB' || group.source === 'LOCAL')) ||
      (item.mediaType === 2 && group.source === 'TV') ||
      (item.mediaType === 3 && (group.source === 'IGDB' || group.source === 'LOCAL')) ||
      (item.mediaType === 6 && group.source === 'LOCAL'),
  )
  return [...new Map(groups.map((group) => [catalogGroupKey(group), group])).values()]
}
