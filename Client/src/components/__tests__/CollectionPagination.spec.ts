import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import CollectionTable from '../CollectionTable.vue'
import type { CollectionItem } from '../../models/collection'
import fi from '../../lang/fi.json'
import en from '../../lang/en.json'
import { waitForTransition } from './helpers/transitions'

const items: CollectionItem[] = Array.from({ length: 31 }, (_, index) => ({
  id: index + 1,
  name: `Item ${String(index + 1).padStart(2, '0')}`,
  mediaType: index % 2 ? 3 : 1,
  mediaFormat: index % 2 ? null : 2,
  platform: index % 2 ? 4 : null,
  info: null,
}))
let wrapper: VueWrapper | undefined
beforeEach(() => {
  // Pagination waits for leave and enter transitions; avoid wall-clock timing in CI.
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
  await waitForTransition(() => {
    expect(wrapper!.get('.collection-section').attributes('aria-busy')).toBe('false')
    expect(
      wrapper!.find('.collection-row-leave-active, .collection-row-enter-active').exists(),
    ).toBe(false)
  })
}
async function setup(locale = 'fi') {
  wrapper = mount(CollectionTable, {
    attachTo: document.body,
    props: { items, category: 'all', loading: false, error: false },
    global: {
      plugins: [createI18n({ legacy: false, locale, messages: { fi, en } })],
      stubs: { 'transition-group': false },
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
      ).toEqual(['10', '20', '30', 'all'])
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
})
