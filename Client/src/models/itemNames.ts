import type { CollectionItem } from './collection'
import { bookTitle } from './books'
import { musicArtistKey, musicArtistTerms, musicDisplayArtist } from './music'
import { resolveItemNameLanguage } from '../composables/useItemNameLanguage'

function hasTmdbNames(item: CollectionItem) {
  return !!item.tmdbId && (item.mediaType === 1 || item.mediaType === 2)
}

export function displayItemName(item: CollectionItem, locale: string) {
  const artist = item.mediaType === 5 ? musicDisplayArtist(item.music) : ''
  if (artist) {
    const title = item.name.trim()
    return musicArtistKey(title).startsWith(`${musicArtistKey(artist)} - `)
      ? title
      : `${artist} - ${title}`
  }
  if (item.book?.subtitle?.trim()) {
    if (item.name.trim() !== item.book.title.trim()) return item.name
    return bookTitle(item.book)
  }
  if (!hasTmdbNames(item) || item.isNameCustom !== false) return item.name
  const language = resolveItemNameLanguage(locale)
  return (
    item.localizedTitles?.[language]?.trim() ||
    item.sourceMetadata?.originalTitle?.trim() ||
    item.localizedTitles?.[language === 'fi' ? 'en' : 'fi']?.trim() ||
    item.name
  )
}

export function searchableItemNames(item: CollectionItem) {
  const names = hasTmdbNames(item)
    ? [
        item.name,
        ...Object.values(item.localizedTitles ?? {}),
        item.sourceMetadata?.originalTitle ?? '',
      ]
    : [item.name]
  return [
    ...names,
    ...(item.book
      ? [
          ...item.book.authors,
          ...item.book.isbn,
          item.book.title,
          item.book.subtitle ?? '',
          bookTitle(item.book),
        ]
      : []),
    ...(item.mediaType === 5 ? [displayItemName(item, 'en')] : []),
    ...(item.music
      ? [
          item.music.artist,
          item.music.title,
          item.music.catalogNumber,
          ...musicArtistTerms(item.music).flatMap((artist) => artist.names),
        ]
      : []),
    ...(item.collectionContents?.map((entry) => entry.name) ?? []),
  ]
}
