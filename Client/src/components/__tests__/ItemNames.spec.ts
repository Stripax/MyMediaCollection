import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadItemNameLanguage, useItemNameLanguage } from '../../composables/useItemNameLanguage'
import { displayItemName, searchableItemNames } from '../../models/itemNames'
import type { CollectionItem } from '../../models/collection'

afterEach(() => {
  useItemNameLanguage().value = 'auto'
  vi.unstubAllGlobals()
})

const movie: CollectionItem = {
  id: 1,
  name: 'Tappajahai',
  mediaType: 1,
  mediaFormat: 2,
  info: null,
  tmdbId: 578,
  isNameCustom: false,
  localizedTitles: { fi: 'Tappajahai', en: 'Jaws' },
  sourceMetadata: {
    source: 'TMDB',
    title: 'Tappajahai',
    originalTitle: 'Jaws',
    overview: '',
    releaseDate: null,
    language: 'fi-FI',
    platforms: [],
    fetchedAt: null,
  },
}

describe('Collection item display names', () => {
  it('uses an independent name language while preserving custom names and bilingual search', () => {
    const preference = useItemNameLanguage()
    preference.value = 'en'
    expect(displayItemName(movie, 'fi')).toBe('Jaws')
    preference.value = 'fi'
    expect(displayItemName(movie, 'en')).toBe('Tappajahai')
    expect(displayItemName({ ...movie, isNameCustom: true, name: 'My title' }, 'en')).toBe(
      'My title',
    )
    expect(searchableItemNames(movie)).toContain('Jaws')
    expect(searchableItemNames(movie)).toContain('Tappajahai')
    preference.value = 'auto'
    expect(displayItemName(movie, 'en')).toBe('Jaws')
  })
  it('loads the saved preference and ignores invalid values', () => {
    const values = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    })
    useItemNameLanguage().value = 'fi'
    expect(values.get('mmc-item-name-language')).toBe('fi')
    useItemNameLanguage().value = 'auto'
    values.set('mmc-item-name-language', 'en')
    loadItemNameLanguage()
    expect(displayItemName(movie, 'fi')).toBe('Jaws')
    values.set('mmc-item-name-language', 'invalid')
    loadItemNameLanguage()
    expect(displayItemName(movie, 'fi')).toBe('Tappajahai')
  })
  it('uses the selected language for TMDB movie and TV names', () => {
    for (const mediaType of [1, 2]) {
      expect(displayItemName({ ...movie, mediaType }, 'fi')).toBe('Tappajahai')
      expect(displayItemName({ ...movie, mediaType }, 'en')).toBe('Jaws')
    }
  })
  it('preserves manually added and user-renamed names', () => {
    expect(displayItemName({ ...movie, isNameCustom: true, name: 'My copy' }, 'en')).toBe('My copy')
    expect(displayItemName({ ...movie, tmdbId: null, name: 'Manual copy' }, 'en')).toBe(
      'Manual copy',
    )
    expect(displayItemName({ ...movie, isNameCustom: undefined }, 'en')).toBe('Tappajahai')
    expect(displayItemName({ ...movie, mediaType: 3, name: 'Game' }, 'en')).toBe('Game')
  })
  it('falls back to the original title when the selected translation is missing', () => {
    expect(displayItemName({ ...movie, localizedTitles: { fi: 'Tappajahai' } }, 'en')).toBe('Jaws')
    expect(displayItemName({ ...movie, localizedTitles: null, sourceMetadata: null }, 'en')).toBe(
      'Tappajahai',
    )
    expect(searchableItemNames(movie)).toContain('Tappajahai')
    expect(searchableItemNames(movie)).toContain('Jaws')
    expect(searchableItemNames({ ...movie, tmdbId: null })).toEqual(['Tappajahai'])
  })
})
