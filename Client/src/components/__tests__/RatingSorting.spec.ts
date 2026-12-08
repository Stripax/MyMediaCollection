import { afterEach, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import CollectionTable from '../CollectionTable.vue'
import CollectionRatings from '../CollectionRatings.vue'
import { useSnackbar } from '../../composables/useSnackbar'
import type { CollectionItem } from '../../models/collection'
import fi from '../../lang/fi.json'
import en from '../../lang/en.json'
let wrapper: VueWrapper | undefined
const items: CollectionItem[] = [
  { id: 1, name: 'Zulu', mediaType: 1, mediaFormat: 2, info: null, userRating: 1.5 },
  {
    id: 2,
    name: 'Alpha',
    mediaType: 3,
    platform: 9,
    mediaFormat: null,
    info: null,
    userRating: 2.5,
  },
  { id: 3, name: 'Beta', mediaType: 4, mediaFormat: 4, info: null, userRating: 5 },
  { id: 4, name: 'Delta', mediaType: 1, mediaFormat: 2, info: null },
  {
    id: 5,
    name: 'Echo',
    mediaType: 3,
    platform: 18,
    mediaFormat: null,
    info: null,
    userRating: 3.5,
  },
].map((item, index) => ({
  ...item,
  sourceMetadata:
    index === 3
      ? undefined
      : {
          source: index === 2 ? 'BGG' : index === 0 ? 'TMDB' : 'IGDB',
          title: item.name,
          originalTitle: null,
          overview: '',
          releaseDate: null,
          language: null,
          platforms: [],
          fetchedAt: null,
          ratings: {
            source: index === 2 ? 'BGG' : index === 0 ? 'TMDB' : 'IGDB',
            scale: index === 0 || index === 2 ? 10 : 100,
            average: [8.2, 95, 8.5, 0, 82][index]!,
            count: 100,
            criticAverage: index === 1 ? 10 : null,
            criticCount: index === 1 ? 1 : null,
          },
        },
})) as CollectionItem[]
const plugins = (locale = 'fi') => [createI18n({ legacy: false, locale, messages: { fi, en } })]
function table(locale = 'fi') {
  vi.stubGlobal('scrollTo', vi.fn())
  wrapper = mount(CollectionTable, {
    props: { items, category: 'all', loading: false, error: false },
    global: { plugins: plugins(locale), stubs: { transition: false, 'transition-group': false } },
  })
  return wrapper
}
const ids = () =>
  wrapper!
    .findAll('tbody tr[data-item-id]:not([aria-hidden="true"])')
    .map((row) => Number(row.attributes('data-item-id')))
afterEach(() => {
  wrapper?.unmount()
  useSnackbar().dismiss()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

it.each(['fi', 'en'])(
  'sorts normalized provider ratings in both directions and restores default order in %s',
  async (locale) => {
    const view = table(locale)
    const button = view.get('[data-rating-sort="provider"]')
    const labels = locale === 'fi' ? fi : en
    expect(button.attributes('aria-label')).toBe(labels.ratings.sortProviderDescending)
    await button.trigger('click')
    expect(ids()).toEqual([2, 3, 1, 5, 4])
    expect(view.get('th.collection-ratings-column').attributes('aria-sort')).toBe('descending')
    expect(button.attributes('aria-label')).toBe(labels.ratings.sortProviderAscending)
    await button.trigger('click')
    expect(ids()).toEqual([1, 5, 3, 2, 4])
    expect(button.attributes('aria-label')).toBe(labels.ratings.sortProviderDefault)
    await button.trigger('click')
    expect(ids()).toEqual([1, 2, 3, 4, 5])
    expect(view.get('th.collection-ratings-column').attributes('aria-sort')).toBe('none')
  },
)

it('sorts personal ratings with missing values last and resets the other sort modes', async () => {
  const view = table()
  const own = view.get('[data-rating-sort="own"]')
  await view.get('[data-rating-sort="provider"]').trigger('click')
  await own.trigger('click')
  expect(ids()).toEqual([3, 5, 2, 1, 4])
  expect(view.get('[data-rating-sort="provider"]').attributes('aria-pressed')).toBe('false')
  await own.trigger('click')
  expect(ids()).toEqual([1, 2, 5, 3, 4])
  await own.trigger('click')
  expect(ids()).toEqual([1, 2, 3, 4, 5])
  await own.trigger('click')
  await view.get('thead .collection-sort-button').trigger('click')
  expect(ids()).toEqual([2, 3, 4, 5, 1])
  expect(own.attributes('aria-pressed')).toBe('false')
  await own.trigger('click')
  expect(view.get('th:first-child').attributes('aria-sort')).toBe('none')
  await view.get('.collection-category-sort-button').trigger('click')
  expect(own.attributes('aria-pressed')).toBe('false')
})

it('combines rating sorting with name search and category changes', async () => {
  const view = table()
  await view.get('[data-rating-sort="provider"]').trigger('click')
  await view.get('input[type="search"]').setValue('Alpha')
  expect(ids()).toEqual([2])
  await view.get('input[type="search"]').setValue('')
  expect(ids()).toEqual([2, 3, 1, 5, 4])
  await view.setProps({ category: 'videoGames' })
  await vi.waitFor(() => expect(view.get('table').attributes('data-category')).toBe('videoGames'))
  expect(ids()).toEqual([2, 5])
  expect(view.get('[data-rating-sort="provider"]').attributes('aria-pressed')).toBe('true')
})

it('sorts the whole collection before pagination and returns to the first page when the sort changes', async () => {
  const view = table()
  const many = Array.from({ length: 12 }, (_, index) => ({
    ...items[0]!,
    id: index + 1,
    name: `Movie ${index + 1}`,
    userRating: 1 + (index % 5),
    sourceMetadata: {
      ...items[0]!.sourceMetadata!,
      ratings: { ...items[0]!.sourceMetadata!.ratings!, average: index + 1, scale: 100 },
    },
  }))
  await view.setProps({ items: many })
  await vi.waitFor(() => expect(ids()).toHaveLength(10))
  await view.get('[data-rating-sort="provider"]').trigger('click')
  await vi.waitFor(() => expect(ids()).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3]))
  const next = view
    .findAll('.collection-pagination button')
    .find((button) => button.text() === fi.collection.pagination.next)!
  await next.trigger('click')
  await vi.waitFor(() => expect(ids()).toEqual([2, 1]))
  await view.get('[data-rating-sort="own"]').trigger('click')
  await vi.waitFor(() => expect(ids()).toHaveLength(10))
  expect(ids().slice(0, 4)).toEqual([5, 10, 4, 9])
})

it.each(['fi', 'en'])(
  'shows numeric score, scale and vote count only in the animated provider tooltip in %s',
  async (locale) => {
    wrapper = mount(CollectionRatings, {
      props: { item: items[1]! },
      global: { plugins: plugins(locale) },
    })
    expect(wrapper.find('.rating-average').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('95')
    expect(wrapper.get('.rating-source-stars').attributes('aria-label')).toContain('95 / 100')
    await wrapper.get('.rating-source-score .rating-tooltip').trigger('mouseenter')
    const text = wrapper.get('[role="tooltip"]').text()
    expect(text).toContain('IGDB')
    expect(text).toContain('95 / 100')
    expect(text).toContain('100')
    expect(text).toContain((locale === 'fi' ? fi : en).ratings.users)
    expect(text).not.toContain((locale === 'fi' ? fi : en).ratings.critics)
    await wrapper.get('.rating-source-score .rating-tooltip').trigger('mouseleave')
    expect(wrapper.find('[role="tooltip"]').exists()).toBe(false)
    expect(wrapper.get('.rating-own-score [role="img"]').attributes('aria-label')).toContain(
      locale === 'fi' ? '2,5' : '2.5',
    )
    await wrapper.get('.rating-own-tooltip').trigger('mouseenter')
    expect(wrapper.get('[role="tooltip"]').text()).toBe(
      locale === 'fi' ? '2,5 / 5 tähteä' : '2.5 / 5 stars',
    )
    expect(wrapper.get('.rating-own-stars').attributes('aria-describedby')).toBe(
      wrapper.get('[role="tooltip"]').attributes('id'),
    )
    await wrapper.get('.rating-own-tooltip').trigger('mouseleave')
    expect(wrapper.find('[role="tooltip"]').exists()).toBe(false)
  },
)
