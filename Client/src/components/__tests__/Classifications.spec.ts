import { afterEach, expect, it, vi } from 'vitest'
import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { nextTick } from 'vue'
import CollectionTable from '../CollectionTable.vue'
import CatalogImportDialog from '../CatalogImportDialog.vue'
import CollectionItemDialog from '../CollectionItemDialog.vue'
import SourceClassifications from '../SourceClassifications.vue'
import type { CollectionItem, CollectionSourceMetadata } from '../../models/collection'
import type { CatalogClassifications } from '../../models/classifications'
import { useSnackbar } from '../../composables/useSnackbar'
import fi from '../../lang/fi.json'
import en from '../../lang/en.json'

const english: CatalogClassifications = {
  genres: [
    { id: 28, name: 'Action' },
    { id: 878, name: 'Science Fiction' },
  ],
  topics: [],
  mechanics: [],
}
const finnish: CatalogClassifications = {
  ...english,
  genres: [
    { id: 28, name: 'Toiminta' },
    { id: 878, name: 'Tieteiselokuva' },
  ],
}
const board: CatalogClassifications = {
  genres: [],
  topics: [{ id: 1001, name: 'Fantasy' }],
  mechanics: [{ id: 2001, name: 'Deck Building' }],
}
const metadata: CollectionSourceMetadata = {
  source: 'TMDB',
  title: 'Title',
  originalTitle: null,
  overview: 'Overview',
  releaseDate: null,
  language: 'en-US',
  platforms: [],
  fetchedAt: null,
  classifications: english,
  localizedClassifications: { en: english, fi: finnish },
}
const items: CollectionItem[] = [
  { id: 1, name: 'Movie', mediaType: 1, mediaFormat: 2, info: null, sourceMetadata: metadata },
  {
    id: 2,
    name: 'Game',
    mediaType: 3,
    mediaFormat: null,
    platform: 26,
    info: null,
    sourceMetadata: { ...metadata, source: 'IGDB', localizedClassifications: null },
  },
  {
    id: 3,
    name: 'Board game',
    mediaType: 4,
    mediaFormat: 4,
    info: null,
    sourceMetadata: {
      ...metadata,
      source: 'BGG',
      classifications: board,
      localizedClassifications: null,
    },
  },
  { id: 4, name: 'Manual', mediaType: 1, mediaFormat: 1, info: null },
]
let wrapper: VueWrapper | undefined
const plugins = (locale = 'fi') => [createI18n({ legacy: false, locale, messages: { fi, en } })]
afterEach(() => {
  wrapper?.unmount()
  document.body.innerHTML = ''
  useSnackbar().dismiss()
  vi.unstubAllGlobals()
})
const ids = () =>
  wrapper!
    .findAll('tbody tr[data-item-id]:not([aria-hidden="true"])')
    .map((row) => Number(row.attributes('data-item-id')))

it('localizes details and falls back to provider names if a translation is missing', async () => {
  const i18n = createI18n({ legacy: false, locale: 'fi', messages: { fi, en } })
  wrapper = mount(SourceClassifications, { props: { metadata }, global: { plugins: [i18n] } })
  expect(wrapper.text()).toContain('LajityypitToiminta, Tieteiselokuva')
  i18n.global.locale.value = 'en'
  await nextTick()
  expect(wrapper.text()).toContain('GenresAction, Science Fiction')
  await wrapper.setProps({ metadata: { classifications: board } })
  expect(wrapper.text()).toContain('TopicsFantasy')
  expect(wrapper.text()).toContain('Game mechanicsDeck Building')
  await wrapper.setProps({ metadata: {} })
  expect(wrapper.find('dl').exists()).toBe(false)
})

it.each(['fi', 'en'])(
  'filters by clicking genre tags and shows a translated animated tooltip in %s',
  async (locale) => {
    vi.stubGlobal('scrollTo', vi.fn())
    wrapper = mount(CollectionTable, {
      props: {
        items: [
          ...items,
          { ...items[0]!, id: 5, name: 'TV series', mediaType: 2, mediaFormat: 1 },
          { ...items[3]!, id: 6, name: 'Movie without genres', mediaFormat: 2 },
        ],
        category: 'all',
        loading: false,
        error: false,
      },
      global: { plugins: plugins(locale), stubs: { transition: true, 'transition-group': false } },
    })
    const action = wrapper.get('tr[data-item-id="1"] .genre-tooltip')
    await action.trigger('mouseenter')
    const tooltip = document.body.querySelector('[role="tooltip"]')!
    expect(tooltip.textContent).toBe(
      locale === 'fi' ? 'Näytä saman lajityypin nimikkeet' : 'Show items of the same genre',
    )
    expect(action.get('button').attributes('aria-describedby')).toBe(tooltip.id)
    await action.get('button').trigger('click')
    expect(ids()).toEqual([1, 5])
    expect(action.get('button').attributes('aria-pressed')).toBe('true')
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull()
    await action.trigger('mouseenter')
    expect(document.body.querySelector('[role="tooltip"]')?.textContent).toBe(
      locale === 'fi' ? 'Poista lajityyppisuodatus' : 'Remove genre filter',
    )
    await action.trigger('mouseleave')
    const otherGenre = wrapper.get('tr[data-item-id="1"]').findAll('.genre-tooltip')[1]!
    await otherGenre.trigger('mouseenter')
    expect(document.body.querySelector('[role="tooltip"]')?.textContent).toBe(
      locale === 'fi' ? 'Näytä saman lajityypin nimikkeet' : 'Show items of the same genre',
    )
    await otherGenre.trigger('mouseleave')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    await wrapper.get('.collection-filters-toggle').trigger('click')
    const genres = wrapper.get('select[name="Filtergenres"]')
    expect((genres.element as HTMLSelectElement).value).toBe('TMDB:genres:28')
    await wrapper.get('select[name="FilterCategory"]').setValue('1')
    await wrapper.get('select[name="FilterFormat"]').setValue('2')
    await wrapper.get('input[type="search"]').setValue('Movie')
    await wrapper.get('tr[data-item-id="1"] .genre-badge').trigger('click')
    expect((wrapper.get('select[name="FilterFormat"]').element as HTMLSelectElement).value).toBe(
      '2',
    )
    expect((wrapper.get('input[type="search"]').element as HTMLInputElement).value).toBe('Movie')
    expect(ids()).toEqual([1])
    await wrapper.get('tr[data-item-id="1"] .genre-badge').trigger('click')
    expect((genres.element as HTMLSelectElement).value).toBe('')
    expect(wrapper.get('tr[data-item-id="1"] .genre-badge').attributes('aria-pressed')).toBe(
      'false',
    )
    expect(ids()).toEqual([1, 6])
    await wrapper.get('tr[data-item-id="1"] .genre-tooltip').trigger('mouseenter')
    expect(document.body.querySelector('[role="tooltip"]')?.textContent).toBe(
      locale === 'fi' ? 'Näytä saman lajityypin nimikkeet' : 'Show items of the same genre',
    )
    await wrapper.get('tr[data-item-id="1"] .genre-tooltip').trigger('mouseleave')
    expect((wrapper.get('select[name="FilterCategory"]').element as HTMLSelectElement).value).toBe(
      '1',
    )
    expect((wrapper.get('select[name="FilterFormat"]').element as HTMLSelectElement).value).toBe(
      '2',
    )
    expect((wrapper.get('input[type="search"]').element as HTMLInputElement).value).toBe('Movie')
    await wrapper.get('tr[data-item-id="1"] .genre-badge').trigger('click')
    expect(ids()).toEqual([1])
    await wrapper.get('tr[data-item-id="1"]').findAll('.genre-badge')[1]!.trigger('click')
    expect((genres.element as HTMLSelectElement).value).toBe('TMDB:genres:878')
    await wrapper.get('.collection-filters-clear').trigger('click')
    await wrapper.get('input[type="search"]').setValue('')
    await wrapper.get('tr[data-item-id="2"] .genre-badge').trigger('click')
    expect(ids()).toEqual([2])
    expect((genres.element as HTMLSelectElement).value).toBe('IGDB:genres:28')
  },
)

it('shows separate genre tags, unions box-member genres and filters by stable provider IDs with search and category filters', async () => {
  vi.stubGlobal('scrollTo', vi.fn())
  wrapper = mount(CollectionTable, {
    props: { items, category: 'all', loading: false, error: false },
    global: { plugins: plugins(), stubs: { transition: false, 'transition-group': false } },
  })
  expect(
    wrapper
      .get('tr[data-item-id="1"]')
      .findAll('.genre-badge')
      .map((tag) => tag.text()),
  ).toEqual(['Toiminta', 'Tieteiselokuva'])
  await wrapper.get('.collection-filters-toggle').trigger('click')
  const genres = wrapper.get('select[name="Filtergenres"]')
  expect(genres.get('option[value="TMDB:genres:28"]').text()).toBe('Toiminta (TMDB)')
  expect(genres.get('option[value="IGDB:genres:28"]').text()).toBe('Action (IGDB)')
  await genres.setValue('TMDB:genres:28')
  expect(ids()).toEqual([1])
  await wrapper.get('input[type="search"]').setValue('Missing')
  expect(ids()).toEqual([])
  await wrapper.get('input[type="search"]').setValue('')
  await genres.setValue('unknown')
  expect(ids()).toEqual([3, 4])
  await wrapper.get('.collection-filters-clear').trigger('click')
  await wrapper.get('select[name="FilterCategory"]').setValue('4')
  expect(wrapper.find('select[name="Filtergenres"]').exists()).toBe(false)
  await wrapper.get('select[name="Filtertopics"]').setValue('BGG:topics:1001')
  await wrapper.get('select[name="Filtermechanics"]').setValue('BGG:mechanics:2001')
  expect(ids()).toEqual([3])
  await wrapper.get('select[name="Filtermechanics"]').setValue('unknown')
  expect(ids()).toEqual([])
  await wrapper.setProps({
    category: 'movies',
    items: [
      {
        ...items[3]!,
        isCollection: true,
        collectionContents: [
          { name: 'First', sourceMetadata: metadata },
          { name: 'Second', sourceMetadata: metadata },
        ],
      },
    ],
  })
  await vi.waitFor(() => expect(ids()).toEqual([4]))
  expect(wrapper.get('tr[data-item-id="4"]').findAll('.genre-badge')).toHaveLength(2)
  await wrapper.get('select[name="Filtergenres"]').setValue('TMDB:genres:28')
  expect(ids()).toEqual([4])
})

it.each(['tmdb', 'igdb', 'bgg'] as const)(
  'shows %s classifications in the import and edit windows',
  async (source) => {
    vi.stubGlobal('scrollTo', vi.fn())
    const data = source === 'bgg' ? board : english
    const result = {
      title: 'Example',
      overview: 'Description',
      releaseDate: null,
      classifications: data,
      ...(source === 'tmdb'
        ? {
            tmdbId: 603,
            mediaType: 1,
            language: 'en-US',
            originalTitle: 'Example',
            posterPath: null,
          }
        : source === 'igdb'
          ? { igdbId: 603, platforms: ['PC (Microsoft Windows)'], coverImageId: null }
          : {
              bggId: 603,
              imageUrl: null,
              yearPublished: null,
              minPlayers: 1,
              maxPlayers: 4,
              minAge: 8,
              playingTime: 30,
            }),
    }
    const requests = vi.fn(
      async (url: string) =>
        new Response(
          JSON.stringify(
            url.includes('/search?')
              ? {
                  page: 1,
                  totalPages: 1,
                  results: [{ ...result, ...(source === 'tmdb' ? { classifications: null } : {}) }],
                }
              : result,
          ),
          { status: 200 },
        ),
    )
    vi.stubGlobal('fetch', requests)
    const category = source === 'tmdb' ? 'movies' : source === 'igdb' ? 'videoGames' : 'boardGames'
    wrapper = mount(CatalogImportDialog, {
      props: { source, category },
      attachTo: document.body,
      global: { plugins: plugins('en'), stubs: { transition: false } },
    })
    await wrapper.get(`.${source}-add-button`).trigger('click')
    await flushPromises()
    const dialog = new DOMWrapper(document.querySelector<HTMLElement>('[role="dialog"]')!)
    await dialog.get('input[type="search"]').setValue('Example')
    await dialog.get('.tmdb-search-form').trigger('submit')
    await flushPromises()
    await dialog.get('.tmdb-result').trigger('click')
    await flushPromises()
    const details = dialog.get('.source-classifications')
    expect(details.text()).toContain(source === 'bgg' ? 'Fantasy' : 'Action, Science Fiction')
    if (source !== 'igdb')
      expect(requests.mock.calls.some(([url]) => url.includes('/details?'))).toBe(true)
    wrapper.unmount()
    document.body.innerHTML = ''
    const item = items[source === 'tmdb' ? 0 : source === 'igdb' ? 1 : 2]!
    wrapper = mount(CollectionItemDialog, {
      props: { item, category },
      attachTo: document.body,
      global: { plugins: plugins('en'), stubs: { transition: false } },
    })
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(document.querySelector('.source-classifications')?.textContent).toContain(
      source === 'bgg' ? 'Fantasy' : 'Action, Science Fiction',
    )
  },
)
