import type { CollectionItem } from './collection'
import { bookGenreNames } from './books'

export interface CatalogTerm {
  id: number
  name: string
}
export type ClassificationKind = 'genres' | 'topics' | 'mechanics'
export interface CatalogClassifications {
  genres: CatalogTerm[]
  topics: CatalogTerm[]
  mechanics: CatalogTerm[]
}
export interface ClassifiedMetadata {
  classifications?: CatalogClassifications | null
  localizedClassifications?: Partial<Record<'fi' | 'en', CatalogClassifications>> | null
}
export interface ClassificationOption {
  value: string
  label: string
}
export function classificationTerms(
  metadata: ClassifiedMetadata | null | undefined,
  kind: ClassificationKind,
  locale: string,
) {
  const language = locale.startsWith('fi') ? 'fi' : 'en'
  const fallback =
    metadata?.localizedClassifications?.en?.[kind] ?? metadata?.classifications?.[kind] ?? []
  const translated = metadata?.localizedClassifications?.[language]?.[kind]
  const terms = translated?.length ? translated : fallback
  return terms.filter((term) => term.id > 0 && term.name.trim())
}
export function itemClassificationTerms(
  item: CollectionItem,
  kind: ClassificationKind,
  locale: string,
) {
  if (item.mediaType === 6 && kind === 'genres')
    return bookGenreNames(item.book?.genres).map((name, index) => ({
      id: index + 1,
      name,
      source: 'Google Books',
      key: 'Google Books:genres:' + name.trim().toLowerCase(),
    }))
  if (item.mediaType === 5 && kind === 'genres')
    return (item.music?.genres ?? []).map((name, index) => ({
      id: index + 1,
      name,
      source: 'Discogs',
      key: 'Discogs:genres:' + name.trim().toLowerCase(),
    }))
  const metadata = [
    item.sourceMetadata,
    ...(item.collectionContents?.map((entry) => entry.sourceMetadata) ?? []),
  ]
  const terms = metadata.flatMap((source) =>
    classificationTerms(source, kind, locale).map((term) => ({
      ...term,
      source: source!.source,
      key: `${source!.source}:${kind}:${term.id}`,
    })),
  )
  return [...new Map(terms.map((term) => [term.key, term])).values()]
}
export function classificationOptions(
  items: CollectionItem[],
  kind: ClassificationKind,
  locale: string,
  mediaType: number | '',
): ClassificationOption[] {
  const terms = items
    .filter((item) => mediaType === '' || item.mediaType === mediaType)
    .flatMap((item) => itemClassificationTerms(item, kind, locale))
  return [
    ...new Map(
      terms.map((term) => [
        term.key,
        { value: term.key, label: `${term.name}${mediaType === '' ? ` (${term.source})` : ''}` },
      ]),
    ).values(),
  ].sort((a, b) => a.label.localeCompare(b.label, locale))
}
