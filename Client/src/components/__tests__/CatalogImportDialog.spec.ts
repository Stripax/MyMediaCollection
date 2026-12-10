import { afterEach, describe, expect, it, vi } from 'vitest'
import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import CatalogImportDialog from '../CatalogImportDialog.vue'
import en from '../../lang/en.json'
import fi from '../../lang/fi.json'

let wrapper: VueWrapper | undefined
afterEach(() => {
  wrapper?.unmount()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

const cases = [
  {
    source: 'tmdb',
    category: 'movies',
    result: {
      tmdbId: 603,
      title: 'The Matrix',
      overview: 'Description',
      posterPath: '/matrix.jpg',
    },
    url: 'https://www.themoviedb.org/movie/603',
    tooltip: 'openTmdb',
  },
  {
    source: 'igdb',
    category: 'videoGames',
    result: {
      igdbId: 1942,
      title: 'Example game',
      overview: 'Description',
      coverImageId: 'cover_id',
      platforms: [],
      sourceUrl: 'https://www.igdb.com/games/example',
    },
    url: 'https://www.igdb.com/games/example',
    tooltip: 'openIgdb',
  },
  {
    source: 'bgg',
    category: 'boardGames',
    result: {
      bggId: 13,
      title: 'CATAN',
      overview: 'Description',
      imageUrl: 'https://cf.geekdo-images.com/example/pic123.jpg',
      requiredGames: [],
    },
    url: 'https://boardgamegeek.com/boardgame/13',
    tooltip: 'openBgg',
  },
] as const

describe.each(['fi', 'en'] as const)('catalog import covers in %s', (locale) => {
  it.each(cases)('links the $source cover to its provider and shows its tooltip', async (entry) => {
    vi.stubGlobal('scrollTo', vi.fn())
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockImplementation((url: string) =>
          Promise.resolve(
            new Response(
              JSON.stringify(
                url.includes('/search?')
                  ? { page: 1, totalPages: 1, results: [entry.result] }
                  : entry.result,
              ),
              { status: 200 },
            ),
          ),
        ),
    )
    wrapper = mount(CatalogImportDialog, {
      props: { source: entry.source, category: entry.category },
      attachTo: document.body,
      global: { plugins: [createI18n({ legacy: false, locale, messages: { en, fi } })] },
    })
    await wrapper.get(`.${entry.source}-add-button`).trigger('click')
    await flushPromises()
    const dialog = new DOMWrapper(document.querySelector<HTMLElement>('[role="dialog"]')!)
    await dialog.get('input[type="search"]').setValue(entry.result.title)
    await dialog.get('.tmdb-search-form').trigger('submit')
    await flushPromises()
    await dialog.get('.tmdb-result').trigger('click')
    await flushPromises()

    const link = dialog.get('.catalog-cover-link')
    expect(link.element.tagName).toBe('A')
    expect(link.attributes('href')).toBe(entry.url)
    expect(link.attributes('target')).toBe('_blank')
    expect(link.attributes('rel')).toBe('noopener noreferrer')
    expect(link.get('img').attributes('alt')).toBe(entry.result.title)
    await dialog.get('.catalog-cover-tooltip').trigger('mouseenter')
    expect(dialog.get('[role="tooltip"]').text()).toBe(
      (locale === 'fi' ? fi : en).sourceMetadata[entry.tooltip],
    )
    expect(link.attributes('aria-describedby')).toBe(
      dialog.get('[role="tooltip"]').attributes('id'),
    )
    await dialog.get('.catalog-cover-tooltip').trigger('mouseleave')
    expect(dialog.find('[role="tooltip"]').exists()).toBe(false)
    await dialog.get('input[name="Name"]').setValue('Unsaved title')
    await dialog.get('.cover-preview-trigger').trigger('click')
    await flushPromises()
    const viewer = new DOMWrapper(document.querySelector('.cover-viewer')!)
    expect(viewer.get('img').attributes('alt')).toBe(entry.result.title)
    expect(dialog.get('input[name="Name"]').element).toHaveProperty('value', 'Unsaved title')
    await viewer.get('.item-dialog-cancel').trigger('click')
    await vi.waitFor(() => expect(document.querySelector('.cover-viewer')).toBeNull())
    expect(document.body.contains(dialog.element)).toBe(true)
    expect(dialog.get('input[name="Name"]').element).toHaveProperty('value', 'Unsaved title')
  })
})
