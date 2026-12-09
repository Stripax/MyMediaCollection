import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import CollectionItemDialog from '../CollectionItemDialog.vue'
import CatalogImportDialog from '../CatalogImportDialog.vue'
import { readCollectionDefaults, saveCollectionDefaults } from '../../models/collectionDefaults'
import type { CollectionCategory, CollectionItem } from '../../models/collection'
import en from '../../lang/en.json'
import fi from '../../lang/fi.json'

let wrapper: VueWrapper | undefined
const global = () => ({
  plugins: [createI18n({ legacy: false, locale: 'en', messages: { en, fi } })],
})
const value = (dialog: DOMWrapper<Element>, name: string) =>
  (dialog.get(`select[name="${name}"]`).element as HTMLSelectElement).value

beforeEach(() => {
  const storage = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  })
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('[]')))
  saveCollectionDefaults({
    mediaFormat: 3,
    gamePlatform: 18,
    boardGameFormat: 5,
    isPhysical: false,
  })
})
afterEach(() => {
  wrapper?.unmount()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})
async function manual(category: CollectionCategory, item?: CollectionItem) {
  wrapper = mount(CollectionItemDialog, {
    props: { category, item },
    attachTo: document.body,
    global: global(),
  })
  await wrapper.get('button').trigger('click')
  await flushPromises()
  return new DOMWrapper(document.querySelector('[role="dialog"]')!)
}
describe('New-item defaults', () => {
  it.each([
    ['movies', 'MediaFormat', '3'],
    ['tvSeries', 'MediaFormat', '3'],
    ['videoGames', 'Platform', '18'],
    ['boardGames', 'MediaFormat', '5'],
  ] as const)('uses saved defaults for manual %s additions', async (category, field, expected) => {
    expect(value(await manual(category), field)).toBe(expected)
  })
  it('preserves stored values when editing an existing item', async () => {
    const dialog = await manual('movies', {
      id: 1,
      name: 'Movie',
      mediaType: 1,
      mediaFormat: 2,
      info: null,
    })
    expect(value(dialog, 'MediaFormat')).toBe('2')
  })
  it('rereads defaults when the form is reopened', async () => {
    let dialog = await manual('movies')
    await dialog.get('.item-dialog-cancel').trigger('click')
    saveCollectionDefaults({
      mediaFormat: 2,
      gamePlatform: 9,
      boardGameFormat: 4,
      isPhysical: true,
    })
    await wrapper!.get('button').trigger('click')
    await flushPromises()
    dialog = new DOMWrapper(document.querySelector('[role="dialog"]')!)
    expect(value(dialog, 'MediaFormat')).toBe('2')
  })
  it('falls back to valid initial options for invalid saved values', () => {
    localStorage.setItem('mmc-default-media-format', '999')
    localStorage.setItem('mmc-default-game-platform', 'NaN')
    localStorage.setItem('mmc-default-board-game-format', '1')
    localStorage.setItem('mmc-default-game-is-physical', 'invalid')
    expect(readCollectionDefaults()).toEqual({
      bookFormat: 11,
      musicFormat: 7,
      mediaFormat: 1,
      gamePlatform: '',
      boardGameFormat: 4,
      isPhysical: false,
    })
  })
  it.each([true, false])('uses the saved copy type for manual games (%s)', async (physical) => {
    saveCollectionDefaults({ ...readCollectionDefaults(), isPhysical: physical })
    const dialog = await manual('videoGames')
    expect((dialog.get('input[name="IsPhysical"]').element as HTMLInputElement).checked).toBe(
      physical,
    )
    expect((dialog.get('select[name="Store"]').element as HTMLSelectElement).disabled).toBe(
      physical,
    )
  })
  it.each([true, false])(
    'keeps an existing game copy type instead of its opposite default (%s)',
    async (physical) => {
      saveCollectionDefaults({ ...readCollectionDefaults(), isPhysical: !physical })
      const dialog = await manual('videoGames', {
        id: 1,
        name: 'Existing game',
        mediaType: 3,
        mediaFormat: null,
        platform: 18,
        isPhysical: physical,
        info: null,
      })
      expect((dialog.get('input[name="IsPhysical"]').element as HTMLInputElement).checked).toBe(
        physical,
      )
    },
  )
  it.each([true, false])(
    'uses and saves the default copy type in IGDB imports (%s)',
    async (physical) => {
      saveCollectionDefaults({ ...readCollectionDefaults(), isPhysical: physical })
      const game = {
        igdbId: 1,
        title: 'Game',
        overview: 'Description',
        platforms: ['Nintendo Switch'],
      }
      const request = vi
        .fn()
        .mockImplementation((url: string) =>
          Promise.resolve(
            new Response(
              JSON.stringify(
                url.includes('/search?')
                  ? { results: [game], page: 1, hasNextPage: false }
                  : { id: 1 },
              ),
            ),
          ),
        )
      vi.stubGlobal('fetch', request)
      wrapper = mount(CatalogImportDialog, {
        props: { category: 'videoGames', source: 'igdb' },
        attachTo: document.body,
        global: global(),
      })
      await wrapper.get('button').trigger('click')
      await flushPromises()
      const dialog = new DOMWrapper(document.querySelector('[role="dialog"]')!)
      await dialog.get('input[type="search"]').setValue('Game')
      await dialog.get('.tmdb-search-form').trigger('submit')
      await flushPromises()
      await dialog.get('.tmdb-result').trigger('click')
      await flushPromises()
      expect((dialog.get('input[name="IsPhysical"]').element as HTMLInputElement).checked).toBe(
        physical,
      )
      expect((dialog.get('select[name="Store"]').element as HTMLSelectElement).disabled).toBe(
        physical,
      )
      await dialog.get('.tmdb-import-form').trigger('submit')
      await flushPromises()
      const call = request.mock.calls.find(([url]) => url === '/api/igdb/import')!
      expect(JSON.parse(call[1].body).item.isPhysical).toBe(physical)
    },
  )
  it.each([
    [
      'tmdb',
      'movies',
      { tmdbId: 1, mediaType: 1, title: 'Movie', overview: 'Description' },
      'MediaFormat',
      '3',
    ],
    [
      'bgg',
      'boardGames',
      { bggId: 1, title: 'Board game', overview: 'Description' },
      'MediaFormat',
      '5',
    ],
    [
      'igdb',
      'videoGames',
      { igdbId: 1, title: 'Game', overview: 'Description', platforms: ['Nintendo Switch'] },
      'Platform',
      '18',
    ],
    [
      'igdb',
      'videoGames',
      { igdbId: 1, title: 'Game', overview: 'Description', platforms: ['PlayStation 5'] },
      'Platform',
      '',
    ],
    [
      'igdb',
      'videoGames',
      { igdbId: 1, title: 'Game', overview: 'Description', platforms: [] },
      'Platform',
      '18',
    ],
  ] as const)(
    'uses compatible defaults in %s search (%j)',
    async (source, category, result, field, expected) => {
      vi.stubGlobal(
        'fetch',
        vi
          .fn()
          .mockImplementation((url: string) =>
            Promise.resolve(
              new Response(
                JSON.stringify(
                  url.includes('/search?')
                    ? { page: 1, totalPages: 1, hasNextPage: false, results: [result] }
                    : result,
                ),
              ),
            ),
          ),
      )
      wrapper = mount(CatalogImportDialog, {
        props: { category, source },
        attachTo: document.body,
        global: global(),
      })
      await wrapper.get('button').trigger('click')
      await flushPromises()
      const dialog = new DOMWrapper(document.querySelector('[role="dialog"]')!)
      await dialog.get('input[type="search"]').setValue('Example')
      await dialog.get('.tmdb-search-form').trigger('submit')
      await flushPromises()
      await dialog.get('.tmdb-result').trigger('click')
      await flushPromises()
      expect(value(dialog, field)).toBe(expected)
    },
  )
})
