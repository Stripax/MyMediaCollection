import { afterEach, expect, it, vi } from 'vitest'
import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import StarRating from '../StarRating.vue'
import CollectionRatings from '../CollectionRatings.vue'
import { serviceLogos } from '../../models/serviceLogos'
import SourceRatings from '../SourceRatings.vue'
import CollectionTable from '../CollectionTable.vue'
import CollectionItemDialog from '../CollectionItemDialog.vue'
import IgdbImportDialog from '../IgdbImportDialog.vue'
import { useSnackbar } from '../../composables/useSnackbar'
import fi from '../../lang/fi.json'
import en from '../../lang/en.json'
import type { CollectionItem } from '../../models/collection'
const ratings = {
  source: 'IGDB',
  scale: 100,
  average: 84.5,
  count: 100,
  criticAverage: 91,
  criticCount: 20,
}
const item: CollectionItem = {
  id: 1,
  name: 'Rated game',
  mediaType: 3,
  platform: 9,
  isPhysical: true,
  mediaFormat: null,
  info: null,
  userRating: 3.5,
  sourceMetadata: {
    source: 'IGDB',
    title: 'Game',
    originalTitle: null,
    overview: 'Summary',
    releaseDate: null,
    language: null,
    platforms: [],
    fetchedAt: null,
    ratings,
  },
}
const plugins = (locale = 'fi') => [createI18n({ legacy: false, locale, messages: { fi, en } })]
let wrapper: VueWrapper | undefined
afterEach(() => {
  wrapper?.unmount()
  useSnackbar().dismiss()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

it('allows half-star clicks, bounded keyboard navigation and clearing without accepting 0.5 stars', async () => {
  wrapper = mount(StarRating, {
    props: {
      editable: true,
      modelValue: null,
      'onUpdate:modelValue': (value) => wrapper!.setProps({ modelValue: value }),
    },
    attachTo: document.body,
    global: { plugins: plugins() },
  })
  expect(wrapper.find('[data-rating="0.5"]').exists()).toBe(false)
  await wrapper.get('[data-rating="3.5"]').trigger('click')
  await flushPromises()
  expect(wrapper.get('[data-rating="3.5"]').attributes('aria-checked')).toBe('true')
  await wrapper.get('[role="radiogroup"]').trigger('keydown', { key: 'ArrowRight' })
  await flushPromises()
  expect(wrapper.get('[data-rating="4"]').attributes('aria-checked')).toBe('true')
  await wrapper.get('[role="radiogroup"]').trigger('keydown', { key: 'End' })
  await wrapper.get('[role="radiogroup"]').trigger('keydown', { key: 'ArrowRight' })
  await flushPromises()
  expect(wrapper.get('[data-rating="5"]').attributes('aria-checked')).toBe('true')
  await wrapper.get('.rating-clear').trigger('click')
  await flushPromises()
  expect(wrapper.get('.rating-current').text()).toBe(fi.ratings.noOwn)
})

it.each(['fi', 'en'])(
  'shows user and critic averages with counts and original scale separately in %s',
  async (locale) => {
    wrapper = mount(SourceRatings, { props: { ratings }, global: { plugins: plugins(locale) } })
    const labels = locale === 'fi' ? fi : en
    expect(wrapper.get('.source-user-rating').text()).toContain(`IGDB · ${labels.ratings.users}`)
    expect(wrapper.get('.source-user-rating').text()).toContain(
      locale === 'fi' ? '84,5 / 100' : '84.5 / 100',
    )
    expect(wrapper.get('.source-user-rating').text()).toContain('100')
    expect(wrapper.get('.source-critic-rating').text()).toContain('91 / 100')
    expect(wrapper.get('.source-critic-rating').text()).toContain('20')
    await wrapper.setProps({ ratings: null, source: 'TMDB' })
    expect(wrapper.text()).toContain(labels.ratings.unavailable)
    expect(wrapper.find('.rating-average').exists()).toBe(false)
  },
)

it('places provider user ratings above personal ratings after Name and excludes critics from the table', () => {
  wrapper = mount(CollectionTable, {
    props: { items: [item], category: 'videoGames', loading: false, error: false },
    global: { plugins: plugins(), stubs: { transition: false, 'transition-group': false } },
  })
  expect(wrapper.findAll('th').map((node) => node.text())).toEqual([
    fi.itemForm.name,
    fi.ratings.title,
    fi.collection.actions,
  ])
  const row = wrapper.get('tbody tr[data-item-id="1"]')
  expect(row.findAll('td')[1]!.classes()).toContain('collection-ratings-column')
  const blocks = row.findAll('.collection-ratings > div')
  expect(blocks[0]!.classes()).toContain('source-ratings')
  expect(blocks[1]!.classes()).toContain('rating-own-score')
  expect(row.get('.rating-own-stars').attributes('aria-label')).toContain('3,5')
  expect(row.find('.source-critic-rating').exists()).toBe(false)
})

it.each(['fi', 'en'])(
  'labels the service logo and user icon with translated tooltips in %s',
  async (locale) => {
    wrapper = mount(CollectionRatings, {
      props: { item },
      attachTo: document.body,
      global: { plugins: plugins(locale) },
    })
    const labels = locale === 'fi' ? fi : en
    const source = wrapper.get('.rating-source-score .rating-row-label')
    expect(source.get('img').attributes('src')).toBe(serviceLogos.igdb)
    expect(source.get('[role="img"]').attributes('aria-label')).toBe(
      labels.ratings.sourceTooltip.replace('{source}', 'IGDB'),
    )
    await source.trigger('mouseenter')
    expect(new DOMWrapper(document.body).get('[role="tooltip"]').text()).toBe(
      labels.ratings.sourceTooltip.replace('{source}', 'IGDB'),
    )
    await source.trigger('mouseleave')
    const own = wrapper.get('.rating-own-score .rating-row-label')
    expect(own.find('svg').exists()).toBe(true)
    await own.trigger('mouseenter')
    expect(new DOMWrapper(document.body).get('[role="tooltip"]').text()).toBe(labels.ratings.own)
    await own.trigger('mouseleave')
    await source.get('img').trigger('error')
    expect(source.find('img').exists()).toBe(false)
    expect(source.find('svg').exists()).toBe(true)
  },
)

it.each([
  ['TMDB', 'tmdb'],
  ['IGDB', 'igdb'],
  ['BGG', 'bgg'],
  ['Discogs', 'discogs'],
  ['Google Books', 'googlebooks'],
] as const)('uses the %s service logo', (source, key) => {
  wrapper = mount(CollectionRatings, {
    props: {
      item: {
        ...item,
        sourceMetadata: { ...item.sourceMetadata!, ratings: { ...ratings, source } },
      },
    },
    global: { plugins: plugins() },
  })
  expect(wrapper.get('.rating-service-logo').attributes('src')).toBe(serviceLogos[key])
})

it('saves and clears a personal rating through the normal editor without altering provider scores', async () => {
  const request = vi.fn().mockResolvedValue(new Response(JSON.stringify(item)))
  vi.stubGlobal('fetch', request)
  wrapper = mount(CollectionItemDialog, {
    props: { item },
    attachTo: document.body,
    global: { plugins: plugins(), stubs: { transition: false } },
  })
  await wrapper.get('.collection-edit-button').trigger('click')
  await flushPromises()
  const dialog = new DOMWrapper(document.querySelector<HTMLElement>('[role="dialog"]')!)
  expect(dialog.get('.source-critic-rating').text()).toContain('91 / 100')
  await dialog.get('.rating-clear').trigger('click')
  await dialog.get('form').trigger('submit')
  await vi.waitFor(() => expect(wrapper!.emitted('saved')).toHaveLength(1))
  expect(JSON.parse(request.mock.calls[0]![1].body)).toMatchObject({
    UserRating: null,
    ClearUserRating: true,
  })
  expect(JSON.parse(request.mock.calls[0]![1].body).Ratings).toBeUndefined()
})

it('adds a manually entered title with a half-star personal rating', async () => {
  const request = vi.fn().mockResolvedValue(new Response('{"id":9}'))
  vi.stubGlobal('fetch', request)
  wrapper = mount(CollectionItemDialog, {
    props: { category: 'movies' },
    attachTo: document.body,
    global: { plugins: plugins(), stubs: { transition: false } },
  })
  await wrapper.get('.collection-add-button').trigger('click')
  await flushPromises()
  const dialog = new DOMWrapper(document.querySelector<HTMLElement>('[role="dialog"]')!)
  await dialog.get('input[name="Name"]').setValue('Rated movie')
  await dialog.get('[data-rating="4.5"]').trigger('click')
  await dialog.get('form').trigger('submit')
  await vi.waitFor(() => expect(wrapper!.emitted('saved')).toHaveLength(1))
  expect(JSON.parse(request.mock.calls[0]![1].body).UserRating).toBe(4.5)
})

it('previews provider ratings and includes a personal rating in IGDB import', async () => {
  const game = {
    igdbId: 9300,
    title: 'Rated game',
    overview: 'Summary',
    releaseDate: null,
    coverImageId: null,
    platforms: ['PlayStation 5'],
    ratings,
  }
  const request = vi.fn(
    async (path: string, _options?: RequestInit) =>
      new Response(
        JSON.stringify(
          path.includes('/search?') ? { page: 1, hasNextPage: false, results: [game] } : item,
        ),
      ),
  )
  vi.stubGlobal('fetch', request)
  wrapper = mount(IgdbImportDialog, {
    attachTo: document.body,
    global: { plugins: plugins(), stubs: { transition: false } },
  })
  await wrapper.get('.igdb-add-button').trigger('click')
  await flushPromises()
  const dialog = new DOMWrapper(document.querySelector<HTMLElement>('[role="dialog"]')!)
  await dialog.get('input[name="IgdbQuery"]').setValue('Rated')
  await dialog.get('.tmdb-search-form').trigger('submit')
  await flushPromises()
  await dialog.get('.tmdb-result').trigger('click')
  expect(dialog.get('.source-user-rating').text()).toContain('84,5')
  expect(dialog.get('.source-critic-rating').text()).toContain('91')
  await dialog.get('select[name="Platform"]').setValue('9')
  await dialog.get('input[name="IsPhysical"]').setValue(true)
  await dialog.get('[data-rating="2.5"]').trigger('click')
  await dialog.get('.tmdb-import-form').trigger('submit')
  await vi.waitFor(() => expect(wrapper!.emitted('saved')).toHaveLength(1))
  const imported = request.mock.calls.find(([path]) => path === '/api/igdb/import')!
  expect(JSON.parse(imported[1]!.body as string).item.userRating).toBe(2.5)
})
