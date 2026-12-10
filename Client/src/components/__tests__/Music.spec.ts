import { afterEach, expect, it, vi } from 'vitest'
import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import CatalogImportDialog from '../CatalogImportDialog.vue'
import CollectionItemDialog from '../CollectionItemDialog.vue'
import CollectionTable from '../CollectionTable.vue'
import MusicDetails from '../MusicDetails.vue'
import { musicImageUrl, type MusicMetadata } from '../../models/music'
import { itemSourceUrl } from '../../models/itemSources'
import { displayItemName } from '../../models/itemNames'
import { useSnackbar } from '../../composables/useSnackbar'
import en from '../../lang/en.json'
import fi from '../../lang/fi.json'

const release: MusicMetadata = {
  ratings: {
    source: 'Discogs',
    scale: 5,
    average: 4.25,
    count: 12,
    criticAverage: null,
    criticCount: null,
  },
  discogsId: 100,
  title: 'The Album',
  artist: 'The Artist',
  originalYear: 1979,
  yearPublished: 1999,
  label: 'Label',
  catalogNumber: 'CAT 01',
  country: 'Finland',
  mediaFormat: 8,
  formatDescription: '2, Vinyl, LP, Reissue',
  genres: ['Rock'],
  imageUrl: 'https://i.discogs.com/cover.jpg',
  tracklist: [{ position: 'A1', title: 'Opening song', duration: '3:01' }],
}
const plugins = (locale = 'fi') => [createI18n({ legacy: false, locale, messages: { en, fi } })]
let wrapper: VueWrapper | undefined
afterEach(() => {
  wrapper?.unmount()
  document.body.innerHTML = ''
  useSnackbar().dismiss()
  vi.unstubAllGlobals()
  // Collection defaults handle unavailable browser storage.
})

it.each(['fi', 'en'])('searches and imports a precise Discogs pressing in %s', async (locale) => {
  const fetcher = vi.fn(
    async (url: string, init?: RequestInit) =>
      new Response(
        JSON.stringify(
          url.includes('/search?')
            ? { page: 1, hasNextPage: true, results: [release] }
            : init?.method === 'POST'
              ? { id: 1 }
              : release,
        ),
      ),
  )
  vi.stubGlobal('fetch', fetcher)
  wrapper = mount(CatalogImportDialog, {
    props: { category: 'music', source: 'discogs' },
    attachTo: document.body,
    global: { plugins: plugins(locale) },
  })
  await wrapper.get('.discogs-add-button').trigger('click')
  await flushPromises()
  const dialog = new DOMWrapper(document.querySelector<HTMLElement>('[role="dialog"]')!)
  await dialog.get('input[type="search"]').setValue('The Artist The Album')
  await dialog.get('.tmdb-search-form').trigger('submit')
  await flushPromises()
  expect(dialog.get('.tmdb-result').text()).toContain('CAT 01')
  await dialog.get('.tmdb-result').trigger('click')
  await flushPromises()
  expect(fetcher).toHaveBeenCalledWith('/api/discogs/details?discogsId=100', expect.anything())
  expect(dialog.get('.music-tracklist').text()).toContain('Opening song')
  expect(dialog.findAll('.source-ratings')).toHaveLength(1)
  expect(dialog.get('.source-ratings').text()).toContain('Discogs')
  expect(dialog.get('.source-ratings').text()).not.toContain('TMDB')
  expect(dialog.get('.rating-average').text()).toBe(locale === 'fi' ? '4,3 / 5' : '4.3 / 5')
  expect(dialog.get('.source-ratings').text()).toContain('12')
  expect(dialog.get('select[name="MediaFormat"]').element).toHaveProperty('value', '8')
  expect(dialog.get('.catalog-cover-link').attributes('href')).toBe(
    'https://www.discogs.com/release/100',
  )
  expect(dialog.find('input[name*="Barcode"]').exists()).toBe(false)
  await dialog.get('.tmdb-import-form').trigger('submit')
  await flushPromises()
  const sent = JSON.parse(
    String(fetcher.mock.calls.find(([url]) => url.endsWith('/import'))?.[1]?.body),
  )
  expect(sent).toMatchObject({
    discogsId: 100,
    item: { name: 'The Album', mediaType: 5, mediaFormat: 8 },
  })
})

it('adds music manually with artist and editable tracks using only music formats', async () => {
  const fetcher = vi.fn(
    async (_url: string, _init?: RequestInit) => new Response(JSON.stringify({ id: 1 })),
  )
  vi.stubGlobal('fetch', fetcher)
  wrapper = mount(CollectionItemDialog, {
    props: { category: 'music' },
    attachTo: document.body,
    global: { plugins: plugins() },
  })
  await wrapper.get('.collection-add-button').trigger('click')
  await flushPromises()
  const dialog = new DOMWrapper(document.querySelector<HTMLElement>('[role="dialog"]')!)
  await dialog.get('input[name="Name"]').setValue('Manual album')
  await dialog.get('input[name="artist"]').setValue('Manual artist')
  expect(
    dialog.findAll('select[name="MediaFormat"] option').map((option) => option.attributes('value')),
  ).toEqual(['7', '8', '9', '10', '99'])
  const add = dialog.findAll('button').find((button) => button.text() === fi.music.addTrack)!
  await add.trigger('click')
  await dialog.get('input[name="TrackTitle0"]').setValue('Manual track')
  await dialog.get('form').trigger('submit')
  await flushPromises()
  expect(JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body))).toMatchObject({
    MediaType: 5,
    MediaFormat: 7,
    Music: { artist: 'Manual artist', tracklist: [{ title: 'Manual track' }] },
  })
})

it('finds music by artist and exposes its format, genre and safe source link', async () => {
  const item = {
    id: 1,
    name: release.title,
    mediaType: 5,
    mediaFormat: 8,
    info: null,
    music: release,
  }
  wrapper = mount(CollectionTable, {
    props: { category: 'music', items: [item], loading: false, error: false },
    global: { plugins: plugins() },
  })
  await wrapper.get('input[type="search"]').setValue('The Artist')
  expect(wrapper.text()).toContain('The Album')
  expect(wrapper.text()).toContain('Rock')
  expect(wrapper.get('.collection-ratings .rating-service-logo').attributes('src')).toBe(
    '/discogs.svg',
  )
  expect(wrapper.get('.rating-source-stars').attributes('aria-label')).toContain('12')
  expect(wrapper.get('[data-media-format="8"]').text()).toBe(fi.music.formats['8'])
  expect(itemSourceUrl(item)).toBe('https://www.discogs.com/release/100')
  expect(musicImageUrl('https://evil.example/cover.jpg')).toBeNull()
})

it.each(['fi', 'en'])('labels unrated releases as Discogs without TMDB in %s', (locale) => {
  wrapper = mount(MusicDetails, {
    props: { music: { ...release, ratings: null } },
    global: { plugins: plugins(locale) },
  })
  expect(wrapper.get('.source-ratings').text()).toContain('Discogs')
  expect(wrapper.get('.source-ratings').text()).not.toContain('TMDB')
  expect(wrapper.get('.source-ratings').text()).toContain(
    (locale === 'fi' ? fi : en).ratings.unavailable,
  )
  expect(wrapper.find('.rating-average').exists()).toBe(false)
})

it('formats music names without duplicating artist prefixes or changing other categories', () => {
  const item = {
    id: 1,
    name: 'Flying High',
    mediaType: 5,
    mediaFormat: 7,
    info: null,
    music: { ...release, artist: 'DCX' },
  }
  expect(displayItemName(item, 'fi')).toBe('DCX - Flying High')
  expect(displayItemName({ ...item, name: 'DCX - Flying High' }, 'en')).toBe('DCX - Flying High')
  expect(displayItemName({ ...item, music: { ...release, artist: '' } }, 'fi')).toBe('Flying High')
  expect(displayItemName({ ...item, mediaType: 1 }, 'fi')).toBe('Flying High')
})

it.each(['fi', 'en'])(
  'toggles artist tags and combines artist, format and text filters in %s',
  async (locale) => {
    const album = (id: number, artist: string, name: string, mediaFormat = 7) => ({
      id,
      name,
      mediaType: 5,
      mediaFormat,
      info: null,
      music: { ...release, artist },
    })
    wrapper = mount(CollectionTable, {
      props: {
        category: 'all',
        loading: false,
        error: false,
        items: [
          album(1, 'DCX', 'Flying High'),
          album(2, ' dcx ', 'Second Album', 8),
          album(3, 'DCX Band', 'Another Album'),
          { id: 4, name: 'Flying High movie', mediaType: 1, mediaFormat: 2, info: null },
        ],
      },
      global: { plugins: plugins(locale), stubs: { 'transition-group': false } },
    })
    const ids = () =>
      wrapper!
        .findAll('tbody tr[data-item-id]:not([aria-hidden="true"])')
        .map((row) => Number(row.attributes('data-item-id')))
        .sort()
    expect(wrapper.get('tr[data-item-id="1"] .collection-name-heading').text()).toBe(
      'DCX - Flying High',
    )
    await wrapper.get('tr[data-item-id="1"] .music-artist-badge').trigger('click')
    await vi.waitFor(() => expect(ids()).toEqual([1, 2]))
    expect(wrapper.get('tr[data-item-id="1"] .music-artist-badge').attributes('aria-pressed')).toBe(
      'true',
    )
    await wrapper.get('.collection-filters-toggle').trigger('click')
    expect((wrapper.get('select[name="FilterArtist"]').element as HTMLSelectElement).value).toBe(
      'dcx',
    )
    expect(wrapper.findAll('select[name="FilterArtist"] option')).toHaveLength(3)
    await wrapper.get('tr[data-item-id="1"] .media-format-badge').trigger('click')
    await vi.waitFor(() => expect(ids()).toEqual([1]))
    await wrapper.get('tr[data-item-id="1"] .media-format-badge').trigger('click')
    await wrapper.get('input[type="search"]').setValue('DCX - Flying High')
    await vi.waitFor(() => expect(ids()).toEqual([1]))
    await wrapper.get('input[type="search"]').setValue('')
    await wrapper.get('tr[data-item-id="1"] .music-artist-badge').trigger('click')
    await vi.waitFor(() => expect(ids()).toEqual([1, 2, 3, 4]))
    await wrapper.get('select[name="FilterArtist"]').setValue('dcx band')
    await vi.waitFor(() => expect(ids()).toEqual([3]))
    await wrapper.setProps({ category: 'music' })
    await vi.waitFor(() => expect(ids()).toEqual([1, 2, 3]))
  },
)

it('keeps the album title separate when editing an existing music item', async () => {
  const fetcher = vi.fn(
    async (_url: string, _init?: RequestInit) => new Response(JSON.stringify({ id: 1 })),
  )
  vi.stubGlobal('fetch', fetcher)
  wrapper = mount(CollectionItemDialog, {
    props: {
      category: 'music',
      item: {
        id: 1,
        name: 'Flying High',
        mediaType: 5,
        mediaFormat: 7,
        info: null,
        music: { ...release, artist: 'DCX' },
      },
    },
    attachTo: document.body,
    global: { plugins: plugins() },
  })
  await wrapper.get('.collection-edit-button').trigger('click')
  await flushPromises()
  const dialog = new DOMWrapper(document.querySelector<HTMLElement>('[role="dialog"]')!)
  expect((dialog.get('input[name="Name"]').element as HTMLInputElement).value).toBe('Flying High')
  await dialog.get('form').trigger('submit')
  await flushPromises()
  expect(JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body)).Name).toBe('Flying High')
})
