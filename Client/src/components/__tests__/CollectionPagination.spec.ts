import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { defineComponent, h } from 'vue'
import CollectionTable from '../CollectionTable.vue'
import CollectionPagination from '../CollectionPagination.vue'
import type { CollectionItem } from '../../models/collection'
import fi from '../../lang/fi.json'
import en from '../../lang/en.json'

const items: CollectionItem[] = Array.from({ length: 31 }, (_, index) => ({
  id: index + 1,
  name: `Item ${String(index + 1).padStart(2, '0')}`,
  mediaType: index % 2 ? 3 : 1,
  mediaFormat: index % 2 ? null : 2,
  platform: index % 2 ? 4 : null,
  info: null,
}))
let wrapper: VueWrapper | undefined
const StaticRows = defineComponent({
  setup(_, { slots }) {
    return () => h('tbody', slots.default?.())
  },
})
beforeEach(() => {
  // Keep tooltip and control timers deterministic. Row animation is covered by
  // CollectionRowAnimation.spec.ts, independently of pagination's larger tables.
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'],
  })
  const storage = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  })
})
function ids() {
  return wrapper!
    .findAll('tbody tr[data-item-id]:not([aria-hidden="true"])')
    .map((row) => Number(row.attributes('data-item-id')))
}
async function settle() {
  await flushPromises()
  expect(wrapper!.get('.collection-section').attributes('aria-busy')).toBe('false')
}
async function setup(locale = 'fi') {
  wrapper = mount(CollectionTable, {
    attachTo: document.body,
    props: { items, category: 'all', loading: false, error: false },
    global: {
      plugins: [createI18n({ legacy: false, locale, messages: { fi, en } })],
      stubs: {
        'transition-group': StaticRows,
        // Row editors have their own integration tests. Creating dozens of
        // closed Ark dialogs adds CI work unrelated to pagination assertions.
        CollectionItemDialog: true,
        DeleteCollectionItemDialog: true,
        CollectionInfoDialog: true,
      },
    },
  })
  await wrapper.get('.collection-filters-toggle').trigger('click')
  return wrapper
}
afterEach(() => {
  wrapper?.unmount()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('Collection pagination', () => {
  it.each(['fi', 'en'])(
    'jumps to first/last page and shows translated animated tooltips in %s',
    async (locale) => {
      wrapper = mount(CollectionPagination, {
        props: { page: 4, pageCount: 10, pageSize: 10, total: 100, disabled: false },
        global: {
          plugins: [createI18n({ legacy: false, locale, messages: { fi, en } })],
          stubs: { transition: true },
        },
      })
      const first = wrapper.get('.collection-page-first')
      const last = wrapper.get('.collection-page-last')
      const labels = (locale === 'fi' ? fi : en).collection.pagination
      expect(first.attributes('aria-label')).toBe(labels.first)
      expect(last.attributes('aria-label')).toBe(labels.last)
      await wrapper.get('.collection-page-first-tooltip').trigger('mouseenter')
      expect(document.body.querySelector('[role="tooltip"]')?.textContent).toBe(labels.first)
      expect(first.attributes('aria-describedby')).toBe(
        document.body.querySelector('[role="tooltip"]')?.id,
      )
      await first.trigger('click')
      expect(wrapper.emitted('change')).toEqual([[1]])
      expect(document.body.querySelector('[role="tooltip"]')).toBeNull()
      await wrapper.get('.collection-page-last-tooltip').trigger('mouseenter')
      expect(document.body.querySelector('[role="tooltip"]')?.textContent).toBe(labels.last)
      await last.trigger('click')
      expect(wrapper.emitted('change')).toEqual([[1], [10]])
      await wrapper.setProps({ page: 1 })
      expect(first.attributes('disabled')).toBeDefined()
      expect(last.attributes('disabled')).toBeUndefined()
      await wrapper.setProps({ page: 10 })
      expect(first.attributes('disabled')).toBeUndefined()
      expect(last.attributes('disabled')).toBeDefined()
      await wrapper.setProps({ disabled: true })
      expect(first.attributes('disabled')).toBeDefined()
      expect(last.attributes('disabled')).toBeDefined()
    },
  )

  it.each(['fi', 'en'])(
    'defaults to ten items and pages across the full filtered result in %s',
    async (locale) => {
      const table = await setup(locale)
      const labels = locale === 'fi' ? fi : en
      expect(ids()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
      expect(
        table
          .get('select[name="PageSize"]')
          .findAll('option')
          .map((option) => option.attributes('value')),
      ).toEqual(['10', '20', '30', '50', 'all'])
      expect(table.find('.collection-pagination-settings select[name="PageSize"]').exists()).toBe(
        true,
      )
      expect(table.find('.collection-filters select[name="PageSize"]').exists()).toBe(false)
      expect(table.get('.collection-pagination-range').text()).toBe(
        labels.collection.pagination.range
          .replace('{start}', '1')
          .replace('{end}', '10')
          .replace('{total}', '31'),
      )
      expect(table.get('.collection-page-previous').attributes('disabled')).toBeDefined()
      await table.get('.collection-page-next').trigger('click')
      await settle()
      expect(ids()).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20])
      expect(table.get('[aria-current="page"]').text()).toBe('2')
      await table.get('[data-page="4"]').trigger('click')
      await settle()
      expect(ids()).toEqual([31])
      expect(table.get('.collection-page-next').attributes('disabled')).toBeDefined()
      await table.get('.collection-page-previous').trigger('click')
      await settle()
      expect(ids()).toEqual([21, 22, 23, 24, 25, 26, 27, 28, 29, 30])
    },
  )

  it('supports 20, 30 and all, resets the page and retains page size across category changes', async () => {
    const table = await setup()
    await table.get('.collection-page-next').trigger('click')
    await settle()
    await table.get('[data-page="3"]').trigger('click')
    await settle()
    for (const [size, count] of [
      ['20', 20],
      ['30', 30],
      ['all', 31],
    ] as const) {
      await table.get('select[name="PageSize"]').setValue(size)
      await settle()
      expect(ids()).toHaveLength(count)
      expect(ids()[0]).toBe(1)
      expect(localStorage.getItem('mmc-page-size')).toBe(size)
    }
    expect(table.find('.collection-pagination-controls').exists()).toBe(false)
    expect(table.get('.collection-filters-clear').attributes('disabled')).toBeDefined()
    await table.setProps({ category: 'videoGames' })
    await settle()
    expect(ids()).toEqual(items.filter((item) => item.mediaType === 3).map((item) => item.id))
    expect((table.get('select[name="PageSize"]').element as HTMLSelectElement).value).toBe('all')
    table.unmount()
    const reopened = await setup()
    expect((reopened.get('select[name="PageSize"]').element as HTMLSelectElement).value).toBe('all')
    expect(ids()).toHaveLength(31)
  })

  it('searches and sorts the entire collection before paging and resets the page on criteria changes', async () => {
    const table = await setup()
    await table.get('.collection-page-next').trigger('click')
    await settle()
    await table.get('[data-page="3"]').trigger('click')
    await settle()
    await table.get('input[type="search"]').setValue('Item 31')
    await settle()
    expect(ids()).toEqual([31])
    expect(table.get('.collection-pagination-range').text()).toContain('1–1 / 1')
    await table.get('input[type="search"]').setValue('')
    await settle()
    await table.get('[data-page="2"]').trigger('click')
    await settle()
    await table.get('.collection-sort-button').trigger('click')
    await settle()
    expect(table.get('[aria-current="page"]').text()).toBe('1')
    await table.get('.collection-sort-button').trigger('click')
    await settle()
    expect(ids()).toEqual([31, 30, 29, 28, 27, 26, 25, 24, 23, 22])
    await table.get('select[name="FilterCategory"]').setValue('1')
    await settle()
    expect(ids()).toEqual([31, 29, 27, 25, 23, 21, 19, 17, 15, 13])
    await table.get('input[type="search"]').setValue('Missing')
    await settle()
    expect(ids()).toEqual([])
    expect(table.find('.collection-pagination').exists()).toBe(false)
    expect(table.get('.collection-empty').text()).toBe(fi.collection.noMatches)
  })

  it('clamps the current page when its last item is deleted and resets on sidebar navigation', async () => {
    const table = await setup()
    await table.get('[data-page="4"]').trigger('click')
    await settle()
    await table.setProps({ items: items.slice(0, 30) })
    await settle()
    expect(table.get('[aria-current="page"]').text()).toBe('3')
    expect(ids()).toEqual([21, 22, 23, 24, 25, 26, 27, 28, 29, 30])
    await table.setProps({ category: 'movies' })
    await settle()
    expect(table.get('[aria-current="page"]').text()).toBe('1')
    expect(ids()).toEqual([1, 3, 5, 7, 9, 11, 13, 15, 17, 19])
  })

  it('shows fifty items per page and restores that choice on the next visit', async () => {
    const table = await setup()
    const many = Array.from({ length: 81 }, (_, index) => ({
      ...items[0]!,
      id: index + 1,
      name: `Item ${index + 1}`,
    }))
    await table.setProps({ items: many })
    await settle()
    await table.get('select[name="PageSize"]').setValue('50')
    await settle()
    expect(ids()).toHaveLength(50)
    expect(ids()[49]).toBe(50)
    expect(localStorage.getItem('mmc-page-size')).toBe('50')
    await table.get('.collection-page-next').trigger('click')
    await settle()
    expect(ids()).toHaveLength(31)
    expect(ids()[0]).toBe(51)
    table.unmount()
    const reopened = await setup()
    expect((reopened.get('select[name="PageSize"]').element as HTMLSelectElement).value).toBe('50')
    expect(ids()).toHaveLength(31)
  })

  it.each([
    [1, 3, [1, 2, 3], 0],
    [1, 4, [1, 2, 4], 1],
    [2, 4, [2, 3, 4], 1],
    [1, 10, [1, 2, 10], 1],
    [4, 10, [4, 5, 10], 2],
    [9, 10, [9, 10], 1],
    [10, 10, [10], 1],
  ])(
    'shows current, next and last page with gaps for page %i of %i',
    (page, pageCount, expected, gaps) => {
      wrapper = mount(CollectionPagination, {
        props: {
          page: page as number,
          pageCount: pageCount as number,
          pageSize: 10,
          total: (pageCount as number) * 10,
          disabled: false,
        },
        global: { plugins: [createI18n({ legacy: false, locale: 'fi', messages: { fi, en } })] },
      })
      expect(
        wrapper
          .findAll('.collection-page-number')
          .map((button) => Number(button.attributes('data-page'))),
      ).toEqual(expected)
      expect(wrapper.findAll('.collection-page-gap')).toHaveLength(gaps as number)
      expect(wrapper.findAll('.collection-page-gap').every((gap) => gap.text() === '...')).toBe(
        true,
      )
      expect(wrapper.get('[aria-current="page"]').text()).toBe(String(page))
    },
  )
})
