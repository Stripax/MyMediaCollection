import { afterEach, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import CollectionTable from '../CollectionTable.vue'
import BookDetails from '../BookDetails.vue'
import { bookGenreNames, emptyBook } from '../../models/books'
import type { CollectionItem } from '../../models/collection'
import fi from '../../lang/fi.json'
import en from '../../lang/en.json'

let wrapper: VueWrapper | undefined
afterEach(() => {
  wrapper?.unmount()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})
const plugins = (locale: string) => [createI18n({ legacy: false, locale, messages: { fi, en } })]

it('splits book category paths and deduplicates normalized genres without changing stored data', () => {
  const genres = [
    'Fiction / Science Fiction / General',
    ' science   fiction ',
    'Fiction / Science Fiction / Space Opera',
    'Ｆｉｃｔｉｏｎ',
  ]
  expect(bookGenreNames(genres)).toEqual(['Fiction', 'Science Fiction', 'Space Opera'])
  expect(genres[0]).toBe('Fiction / Science Fiction / General')
  expect(bookGenreNames(['General'])).toEqual(['General'])
  expect(bookGenreNames([' / ', 'Fiction / Yleinen'])).toEqual(['Fiction'])
  expect(bookGenreNames(null)).toEqual([])
})

it.each(['fi', 'en'])(
  'matches simple and hierarchical book genres through tags and filters in %s',
  async (locale) => {
    vi.stubGlobal('scrollTo', vi.fn())
    const items: CollectionItem[] = [
      ['Hierarchical book', ['Fiction / Science Fiction / General']],
      ['Simple book', ['Science fiction']],
      ['Other book', ['History / General']],
    ].map(([name, genres], index) => ({
      id: index + 1,
      name: name as string,
      mediaType: 6,
      mediaFormat: 11,
      info: null,
      book: { ...emptyBook(), title: name as string, genres: genres as string[] },
    }))
    wrapper = mount(CollectionTable, {
      props: { items, category: 'books', loading: false, error: false },
      global: { plugins: plugins(locale), stubs: { transition: true, 'transition-group': false } },
    })
    const ids = () =>
      wrapper!
        .findAll('tbody tr[data-item-id]:not([aria-hidden="true"])')
        .map((row) => row.attributes('data-item-id'))
    const tag = wrapper.get('tr[data-item-id="2"] .genre-badge')
    await tag.trigger('click')
    expect(ids()).toEqual(['1', '2'])
    expect(wrapper.get('tr[data-item-id="1"]').text()).not.toContain('General')
    await wrapper.get('.collection-filters-toggle').trigger('click')
    const filter = wrapper.get('select[name="Filtergenres"]')
    expect((filter.element as HTMLSelectElement).value).toBe('Google Books:genres:science fiction')
    expect(
      filter.findAll('option').filter((option) => /science fiction/i.test(option.text())),
    ).toHaveLength(1)
    await tag.trigger('click')
    expect(ids()).toEqual(['1', '2', '3'])
    await filter.setValue('Google Books:genres:science fiction')
    expect(ids()).toEqual(['1', '2'])
  },
)

it('shows the same simplified genres in book details', () => {
  wrapper = mount(BookDetails, {
    props: { book: { ...emptyBook(), genres: ['Fiction / Science Fiction / General'] } },
    global: { plugins: plugins('en') },
  })
  expect(wrapper.text()).toContain('Fiction, Science Fiction')
  expect(wrapper.text()).not.toContain('General')
})
