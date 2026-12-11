import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import BookImportDialog from '../BookImportDialog.vue'
import WishlistDialog from '../WishlistDialog.vue'
import CollectionItemDialog from '../CollectionItemDialog.vue'
import CollectionTable from '../CollectionTable.vue'
import { useSnackbar } from '../../composables/useSnackbar'
import { bookImage } from '../../models/books'
import fi from '../../lang/fi.json'
import en from '../../lang/en.json'
let wrapper: VueWrapper | undefined
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status })
const book = {
  googlebooksId: 'book-A',
  title: 'Book title',
  subtitle: 'Subtitle',
  authors: ['An Author'],
  publisher: 'Publisher',
  publishedDate: '2024',
  overview: 'Book description',
  isbn: ['9781234567890'],
  pageCount: 320,
  language: 'en',
  genres: ['Fiction'],
  imageUrl: 'https://books.google.com/books/content?id=book-A',
  ratings: {
    source: 'Google Books',
    scale: 5,
    average: 4.25,
    count: 12,
    criticAverage: null,
    criticCount: null,
  },
}
const plugins = () => [createI18n({ legacy: false, locale: 'fi', messages: { fi, en } })]
const series = { source: 'LOCAL' as const, id: 21, name: 'Book saga' }
beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  )
})
afterEach(() => {
  wrapper?.unmount()
  document.body.innerHTML = ''
  useSnackbar().dismiss()
  vi.unstubAllGlobals()
})
it.each(['fi', 'en'])(
  'selects an existing book series and can clear it when editing in %s',
  async (locale) => {
    const item = { id: 42, name: book.title, mediaType: 6, mediaFormat: 11, info: null, book }
    const request = vi.fn(async (url: string, _options?: RequestInit) =>
      url.startsWith('/api/catalog-groups')
        ? json([series])
        : json({ ...item, manualGroups: [series] }),
    )
    vi.stubGlobal('fetch', request)
    wrapper = mount(CollectionItemDialog, {
      props: { item },
      attachTo: document.body,
      global: { plugins: [createI18n({ legacy: false, locale, messages: { fi, en } })] },
    })
    await wrapper.get('.collection-edit-button').trigger('click')
    await flushPromises()
    let dialog = new DOMWrapper(document.querySelector('.item-dialog-edit')!)
    const input = dialog.get('input[name="BookSeries"]')
    ;(input.element as HTMLInputElement).focus()
    await flushPromises()
    await input.setValue('Book')
    await flushPromises()
    await new DOMWrapper(document.body)
      .get('[role="option"][data-value="LOCAL:21"]')
      .trigger('click')
    await dialog.get('input[name="BookSeriesNumber"]').setValue('10')
    await dialog.get('form').trigger('submit')
    await flushPromises()
    const saved = request.mock.calls.find(([url]) => url === '/api/collection/42')!
    expect(JSON.parse(saved[1]!.body as string).ManualGroups).toEqual([series])
    expect(JSON.parse(saved[1]!.body as string).Book.seriesNumber).toBe(10)
    await wrapper.setProps({
      item: { ...item, book: { ...book, seriesNumber: 10 }, manualGroups: [series] },
    })
    await wrapper.get('.collection-edit-button').trigger('click')
    await flushPromises()
    dialog = new DOMWrapper(document.querySelector('.item-dialog-edit')!)
    expect(dialog.get('input[name="BookSeriesNumber"]').element).toHaveProperty('value', '10')
    await dialog.get('input[name="BookSeriesNumber"]').setValue('')
    await dialog.get('.manual-franchise-selections button').trigger('click')
    await dialog.get('form').trigger('submit')
    await flushPromises()
    const updates = request.mock.calls.filter(([url]) => url === '/api/collection/42')
    expect(JSON.parse(updates[updates.length - 1]![1]!.body as string).ManualGroups).toEqual([])
    expect(JSON.parse(updates[updates.length - 1]![1]!.body as string).Book.seriesNumber).toBeNull()
  },
)

it('filters by book series and browses its owned books without provider franchise requests', async () => {
  const first = {
    id: 41,
    name: 'First book',
    mediaType: 6,
    mediaFormat: 11,
    info: null,
    book,
    manualGroups: [series],
  }
  const second = {
    ...first,
    id: 42,
    name: 'Second book',
    book: { ...book, overview: 'Second description' },
  }
  const request = vi.fn().mockResolvedValue(json([]))
  vi.stubGlobal('fetch', request)
  wrapper = mount(CollectionTable, {
    props: {
      items: [first, second, { ...first, id: 43, name: 'Other book', manualGroups: [] }],
      category: 'books',
      loading: false,
      error: false,
    },
    attachTo: document.body,
    global: { plugins: plugins(), stubs: { transition: false, 'transition-group': false } },
  })
  const rows = () => wrapper!.findAll('tr[data-item-id]')
  expect(rows()).toHaveLength(3)
  await wrapper.get('tr[data-item-id="41"] .catalog-group-badge').trigger('click')
  await vi.waitFor(() => expect(rows()).toHaveLength(2))
  await wrapper.get('tr[data-item-id="41"] .catalog-group-badge').trigger('click')
  await vi.waitFor(() => expect(rows()).toHaveLength(3))
  await wrapper.get('tr[data-item-id="41"] .catalog-group-open-button').trigger('click')
  await flushPromises()
  const dialog = new DOMWrapper(document.querySelector('.catalog-group-dialog')!)
  expect(dialog.get('.item-dialog-title').text()).toContain('kirjasarja')
  expect(dialog.findAll('.catalog-group-member-name')).toHaveLength(2)
  await dialog.findAll('.catalog-group-member-name')[1]!.trigger('click')
  await flushPromises()
  expect(dialog.get('.book-details').text()).toContain('Second description')
  expect(dialog.find('select[name="LinkFranchiseItem"]').exists()).toBe(true)
  expect(dialog.find('textarea[name="Info"]').exists()).toBe(false)
  expect(request).not.toHaveBeenCalled()
})
it('orders book series numerically before saved drag order, with unnumbered books last', async () => {
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => (key.startsWith('collection-franchise-order:') ? '[3,2,1,4]' : null),
    setItem: vi.fn(),
  })
  const items = [2, 10, null, 1].map((seriesNumber, index) => ({
    id: index + 1,
    name: `Book ${index + 1}`,
    mediaType: 6,
    mediaFormat: 11,
    info: null,
    book: { ...book, seriesNumber },
    manualGroups: [series],
  }))
  wrapper = mount(CollectionTable, {
    props: { items, category: 'books', loading: false, error: false },
    attachTo: document.body,
    global: { plugins: plugins(), stubs: { transition: false, 'transition-group': false } },
  })
  await wrapper.get('tr[data-item-id="1"] .catalog-group-open-button').trigger('click')
  await flushPromises()
  const dialog = new DOMWrapper(document.querySelector('.catalog-group-dialog')!)
  const order = () =>
    dialog
      .findAll('.catalog-group-member-name')
      .map((button) => button.attributes('data-related-id'))
  expect(order()).toEqual(['4', '1', '2', '3'])
  expect(dialog.findAll('.catalog-group-member-name')[0]!.text()).toContain('Osa 1')
  await wrapper.setProps({
    items: items.map((item) =>
      item.id === 1 ? { ...item, book: { ...item.book, seriesNumber: 20 } } : item,
    ),
  })
  await flushPromises()
  expect(order()).toEqual(['4', '2', '1', '3'])
})

it.each([
  { name: 'Book title', subtitle: ' Subtitle ', expected: 'Book title: Subtitle' },
  { name: 'Book title: Subtitle', subtitle: 'Subtitle', expected: 'Book title: Subtitle' },
  { name: 'Book title', subtitle: '', expected: 'Book title' },
  { name: 'Custom title', subtitle: 'Subtitle', expected: 'Custom title' },
])(
  'prefills the book edit name as $expected and saves it without changing provider metadata',
  async ({ name, subtitle, expected }) => {
    const item = {
      id: 42,
      name,
      mediaType: 6,
      mediaFormat: 11,
      info: null,
      book: { ...book, subtitle },
    }
    const request = vi.fn().mockResolvedValue(json({ ...item, name: expected }))
    vi.stubGlobal('fetch', request)
    wrapper = mount(CollectionItemDialog, {
      props: { item },
      attachTo: document.body,
      global: { plugins: plugins() },
    })
    await wrapper.get('.collection-edit-button').trigger('click')
    await flushPromises()
    const dialog = new DOMWrapper(document.querySelector('.item-dialog-edit')!)
    expect(dialog.get('input[name="Name"]').element).toHaveProperty('value', expected)
    await dialog.get('form').trigger('submit')
    await flushPromises()
    const saved = request.mock.calls.find(([url]) => url === '/api/collection/42')!
    expect(JSON.parse(saved[1].body).Name).toBe(expected)
    expect(item.book.title).toBe('Book title')
    expect(item.book.subtitle).toBe(subtitle)
  },
)

it.each(['fi', 'en'])(
  'finds older and renamed books by subtitle in %s without changing their names',
  async (locale) => {
    const items = [
      { id: 1, name: book.title, mediaType: 6, mediaFormat: 11, info: null, book },
      { id: 2, name: 'Custom name', mediaType: 6, mediaFormat: 12, info: null, book },
      {
        id: 3,
        name: 'Another book',
        mediaType: 6,
        mediaFormat: 11,
        info: null,
        book: { ...book, subtitle: '' },
      },
    ]
    wrapper = mount(CollectionTable, {
      props: { items, category: 'books', loading: false, error: false },
      global: {
        plugins: [createI18n({ legacy: false, locale, messages: { fi, en } })],
        stubs: { transition: true, 'transition-group': false },
      },
    })
    const ids = () =>
      wrapper!
        .findAll('tbody tr[data-item-id]:not([aria-hidden="true"])')
        .map((row) => row.attributes('data-item-id'))
    const search = wrapper.get('input[type="search"]')
    await search.setValue('sUbTiTlE')
    expect(ids()).toEqual(['1', '2'])
    await search.setValue('Book title: Subtitle')
    expect(ids()).toEqual(['1', '2'])
    await wrapper.get('.collection-filters-toggle').trigger('click')
    await wrapper.get('select[name="FilterFormat"]').setValue('11')
    expect(ids()).toEqual(['1'])
    expect(items.map((item) => item.name)).toEqual(['Book title', 'Custom name', 'Another book'])
  },
)

it('adds a manual book using book formats and author/ISBN details', async () => {
  const request = vi.fn().mockResolvedValue(json({ id: 42, name: 'My book', mediaType: 6 }))
  vi.stubGlobal('fetch', request)
  wrapper = mount(CollectionItemDialog, {
    props: { category: 'books' },
    attachTo: document.body,
    global: { plugins: plugins() },
  })
  await wrapper.get('button').trigger('click')
  await flushPromises()
  const form = new DOMWrapper(document.querySelector('.item-dialog-add')!)
  expect(
    form
      .get('select[name="MediaFormat"]')
      .findAll('option')
      .map((option) => option.attributes('value')),
  ).toEqual(['11', '12', '13', '14', '99'])
  await form.get('input[name="Name"]').setValue('My book')
  await form.get('input[name="Bookauthors"]').setValue('First Author, Second Author')
  await form.get('input[name="Bookisbn"]').setValue('9781234567890')
  await form.get('input[name="BookSeriesNumber"]').setValue('2')
  ;(form.get('input[name="BookSeries"]').element as HTMLInputElement).focus()
  await flushPromises()
  await form.get('input[name="BookSeries"]').setValue('My book series')
  await flushPromises()
  await form.get('form').trigger('submit')
  await flushPromises()
  const saved = request.mock.calls.find(([url]) => url === '/api/collection')!
  expect(JSON.parse(saved[1].body)).toMatchObject({
    Name: 'My book',
    MediaType: 6,
    MediaFormat: 11,
    Book: { authors: ['First Author', 'Second Author'], isbn: ['9781234567890'], seriesNumber: 2 },
    ManualGroups: [{ name: 'My book series' }],
  })
})
it.each([
  { wishlist: false, subtitle: 'Subtitle' },
  { wishlist: true, subtitle: 'Subtitle' },
  { wishlist: false, subtitle: '' },
  { wishlist: true, subtitle: '   ' },
])(
  'searches and saves books using the existing form style ($wishlist, subtitle "$subtitle")',
  async ({ wishlist, subtitle }) => {
    const selectedBook = { ...book, subtitle }
    const expectedName = subtitle.trim() ? `Book title: ${subtitle.trim()}` : 'Book title'
    const request = vi.fn(async (url: string, _options?: RequestInit) =>
      url.includes('/search?')
        ? json({ results: [book], page: 1, hasNextPage: false })
        : url.includes('/details?')
          ? json(selectedBook)
          : url === '/api/wishlist' || url === '/api/collection'
            ? json([])
            : json({ id: 42 }),
    )
    vi.stubGlobal('fetch', request)
    wrapper = mount(BookImportDialog, {
      props: { wishlist },
      attachTo: document.body,
      global: { plugins: plugins() },
    })
    await wrapper.get('.books-add-button').trigger('click')
    await flushPromises()
    const dialog = new DOMWrapper(document.querySelector('.books-dialog')!)
    await dialog.get('input[name="BooksQuery"]').setValue('isbn:9781234567890')
    await dialog.get('.books-search').trigger('submit')
    await flushPromises()
    await dialog.get('.tmdb-result').trigger('click')
    await flushPromises()
    expect(dialog.get('input[name="Name"]').element).toHaveProperty('value', expectedName)
    if (!subtitle.trim()) await dialog.get('input[name="Name"]').setValue('My custom title')
    expect(dialog.find('.book-details').exists()).toBe(!wishlist)
    expect(dialog.get('.books-preview a').attributes('href')).toBe(
      'https://books.google.com/books?id=book-A',
    )
    await dialog.get('select[name="MediaFormat"]').setValue('12')
    await dialog.get('.cover-preview-trigger').trigger('click')
    await flushPromises()
    const viewer = new DOMWrapper(document.querySelector('.cover-viewer')!)
    expect(viewer.get('img').attributes('src')).toBe(book.imageUrl)
    await viewer.get('.item-dialog-cancel').trigger('click')
    await vi.waitFor(() => expect(document.querySelector('.cover-viewer')).toBeNull())
    expect(document.body.contains(dialog.element)).toBe(true)
    expect(dialog.get('select[name="MediaFormat"]').element).toHaveProperty('value', '12')
    expect(dialog.find('input[name="BookSeries"]').exists()).toBe(!wishlist)
    if (!wishlist) {
      await dialog.get('input[name="BookSeriesNumber"]').setValue('3')
      await dialog.get('.movie-series-trigger').trigger('click')
      await vi.waitFor(() =>
        expect(document.activeElement).toBe(dialog.get('input[name="BookSeries"]').element),
      )
      await dialog.get('input[name="BookSeries"]').setValue('Imported series')
      await flushPromises()
    }
    await dialog.get('.books-options').trigger('submit')
    await flushPromises()
    const saved = request.mock.calls.find(
      ([url, options]) =>
        url === (wishlist ? '/api/wishlist' : '/api/googlebooks/import') &&
        (options as RequestInit | undefined)?.method === 'POST',
    )
    expect(saved).toBeDefined()
    const body = JSON.parse((saved![1] as RequestInit).body as string)
    expect(body).toMatchObject(
      wishlist
        ? {
            name: subtitle.trim() ? expectedName : 'My custom title',
            mediaType: 6,
            mediaFormat: 12,
            source: 'googlebooks',
            metadata: selectedBook,
          }
        : {
            googlebooksId: 'book-A',
            item: {
              name: subtitle.trim() ? expectedName : 'My custom title',
              mediaType: 6,
              mediaFormat: 12,
            },
          },
    )
    if (!wishlist) {
      expect(body.item.manualGroups).toEqual([{ name: 'Imported series' }])
      expect(body.item.book.seriesNumber).toBe(3)
    }
  },
)
it('prefills a wishlist transfer with full cached book details', async () => {
  const request = vi.fn().mockResolvedValue(json({ id: 42 }))
  vi.stubGlobal('fetch', request)
  const component = mount(BookImportDialog, {
    props: { hideTrigger: true },
    attachTo: document.body,
    global: { plugins: plugins() },
  })
  wrapper = component
  await component.vm.openWish({
    id: 7,
    name: 'Custom name',
    mediaType: 6,
    mediaFormat: 13,
    platform: null,
    info: 'Notes',
    source: 'googlebooks',
    metadata: book,
  })
  await flushPromises()
  const dialog = new DOMWrapper(document.querySelector('.books-dialog')!)
  expect(dialog.get('.book-details').text()).toContain(book.overview)
  expect((dialog.get('input[name="Name"]').element as HTMLInputElement).value).toBe('Custom name')
  await dialog.get('.books-options').trigger('submit')
  await flushPromises()
  expect(JSON.parse(request.mock.calls[0]![1].body)).toMatchObject({
    googlebooksId: 'book-A',
    item: { name: 'Custom name', mediaType: 6, mediaFormat: 13, wishlistId: 7 },
  })
})
it('shows covers, format tags, genres and ratings in the books table', async () => {
  wrapper = mount(CollectionTable, {
    props: {
      items: [
        {
          id: 1,
          name: book.title,
          mediaType: 6,
          mediaFormat: 11,
          book,
          info: null,
          userRating: 3.5,
        },
      ],
      category: 'books',
      loading: false,
      error: false,
    },
    global: { plugins: plugins() },
  })
  expect(wrapper.get('.collection-cover-link').attributes('href')).toContain('books.google.com')
  expect(wrapper.get('.media-format-badge').text()).toBe('Kovakantinen')
  expect(wrapper.text()).toContain('Fiction')
  expect(wrapper.find('.collection-ratings').exists()).toBe(true)
  expect(wrapper.find('.books-add-button').exists()).toBe(true)
  expect(bookImage('https://untrusted.example/cover.jpg')).toBeNull()
})
it('keeps the wishlist open after transferring a book and removes only the transferred wish', async () => {
  let moved = false
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, options?: RequestInit) => {
      if (url === '/api/wishlist')
        return json(
          moved
            ? []
            : [
                {
                  id: 7,
                  name: book.title,
                  mediaType: 6,
                  mediaFormat: 11,
                  platform: null,
                  info: 'Notes',
                  source: 'googlebooks',
                  metadata: book,
                },
              ],
        )
      if (url === '/api/googlebooks/import' && options?.method === 'POST') {
        moved = true
        return json({ id: 42, name: book.title, mediaType: 6 })
      }
      return json([])
    }),
  )
  wrapper = mount(WishlistDialog, {
    attachTo: document.body,
    global: { plugins: plugins(), stubs: { transition: false, 'transition-group': false } },
  })
  await wrapper.get('.wishlist-link').trigger('click')
  await flushPromises()
  const wishlist = new DOMWrapper(document.querySelector('.wishlist-dialog')!)
  await wishlist.get('.wishlist-action-add').trigger('click')
  await flushPromises()
  await new DOMWrapper(document.querySelector('.books-dialog')!)
    .get('.books-options')
    .trigger('submit')
  await flushPromises()
  await vi.waitFor(() => expect(wishlist.findAll('tbody tr')).toHaveLength(0))
  expect(document.querySelector('.wishlist-dialog')).not.toBeNull()
  expect(useSnackbar().notice.value?.messageKey).toBe('collection.notifications.saved.books')
})
