import { afterEach, expect, it, vi } from 'vitest'
import {
  loadItemDescriptionLanguage,
  useItemDescriptionLanguage,
} from '../../composables/useItemDescriptionLanguage'
import { useItemNameLanguage } from '../../composables/useItemNameLanguage'
import { displayItemDescription, loadTmdbDescription } from '../../models/itemDescriptions'
import type { TmdbResult } from '../../models/tmdb'

const movie: TmdbResult = {
  tmdbId: 1,
  mediaType: 1,
  language: 'fi-FI',
  title: 'Suomenkielinen nimi',
  originalTitle: 'English title',
  overview: 'Suomenkielinen kuvaus',
  releaseDate: null,
  posterPath: '/cover.jpg',
}
afterEach(() => {
  useItemDescriptionLanguage().value = 'auto'
  useItemNameLanguage().value = 'auto'
  vi.unstubAllGlobals()
})
it('keeps description and name preferences separate and uses English fallback', () => {
  useItemNameLanguage().value = 'fi'
  useItemDescriptionLanguage().value = 'en'
  const metadata = { overview: 'Default', localizedOverviews: { fi: 'Suomeksi', en: 'English' } }
  expect(displayItemDescription(metadata, 'fi')).toBe('English')
  expect(useItemNameLanguage().value).toBe('fi')
  useItemDescriptionLanguage().value = 'fi'
  expect(displayItemDescription(metadata, 'en')).toBe('Suomeksi')
  expect(
    displayItemDescription({ ...metadata, localizedOverviews: { fi: ' ', en: 'English' } }, 'fi'),
  ).toBe('English')
  expect(displayItemDescription({ overview: 'Single language' }, 'fi')).toBe('Single language')
  useItemDescriptionLanguage().value = 'auto'
  expect(displayItemDescription(metadata, 'en')).toBe('English')
})
it('restores saved description language and rejects invalid stored values', () => {
  const values = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  })
  useItemDescriptionLanguage().value = 'en'
  expect(values.get('mmc-item-description-language')).toBe('en')
  values.set('mmc-item-description-language', 'fi')
  loadItemDescriptionLanguage()
  expect(useItemDescriptionLanguage().value).toBe('fi')
  values.set('mmc-item-description-language', 'invalid')
  loadItemDescriptionLanguage()
  expect(useItemDescriptionLanguage().value).toBe('auto')
})
it('loads the preferred description without replacing the selected title or metadata', async () => {
  useItemDescriptionLanguage().value = 'en'
  const request = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify({
        ...movie,
        title: 'English title',
        overview: 'English description',
        language: 'en-US',
      }),
    ),
  )
  vi.stubGlobal('fetch', request)
  const result = await loadTmdbDescription(movie, 'fi', new AbortController().signal)
  expect(request.mock.calls[0]![0]).toContain('language=en-US')
  expect(result.title).toBe(movie.title)
  expect(result.language).toBe('fi-FI')
  expect(result.overview).toBe('English description')
  expect(result.localizedOverviews).toEqual({ fi: movie.overview, en: 'English description' })
})
it('uses the existing English description if a requested Finnish translation is missing', async () => {
  useItemDescriptionLanguage().value = 'fi'
  const request = vi
    .fn()
    .mockResolvedValue(new Response(JSON.stringify({ ...movie, overview: ' ' })))
  vi.stubGlobal('fetch', request)
  const result = await loadTmdbDescription(
    { ...movie, language: 'en-US', overview: 'English description' },
    'en',
    new AbortController().signal,
  )
  expect(request).toHaveBeenCalledTimes(1)
  expect(request.mock.calls[0]![0]).toContain('language=fi-FI')
  expect(result.overview).toBe('English description')
})
it('reuses descriptions already available in both languages', async () => {
  useItemDescriptionLanguage().value = 'en'
  const request = vi.fn()
  vi.stubGlobal('fetch', request)
  const result = await loadTmdbDescription(
    { ...movie, localizedOverviews: { fi: movie.overview, en: 'English description' } },
    'fi',
    new AbortController().signal,
  )
  expect(request).not.toHaveBeenCalled()
  expect(result.overview).toBe('English description')
})
