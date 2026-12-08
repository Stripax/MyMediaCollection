import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mount, DOMWrapper, flushPromises, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import WishlistDialog from '../WishlistDialog.vue'
import CatalogImportDialog from '../CatalogImportDialog.vue'
import { useSnackbar } from '../../composables/useSnackbar'
import en from '../../lang/en.json'
import fi from '../../lang/fi.json'
let wrapper: VueWrapper | undefined
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const wish = {
  id: 1,
  name: 'Wishlist movie',
  mediaType: 1,
  mediaFormat: 6,
  platform: null,
  info: 'My notes',
  source: null,
  metadata: null,
}
const plugins = (locale = 'fi') => [createI18n({ legacy: false, locale, messages: { en, fi } })]
beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
})
afterEach(() => {
  wrapper?.unmount()
  document.body.innerHTML = ''
  useSnackbar().dismiss()
  vi.unstubAllGlobals()
})
async function open(locale = 'fi', realTransitions = false) {
  wrapper = mount(WishlistDialog, {
    attachTo: document.body,
    global: { plugins: plugins(locale), stubs: { transition: !realTransitions } },
  })
  await wrapper.get('.wishlist-link').trigger('click')
  await flushPromises()
  return new DOMWrapper(document.querySelector('.wishlist-dialog')!)
}
it.each(['fi', 'en'])(
  'shows four actions and keeps wishlist open after a successful transfer (%s)',
  async (locale) => {
    let moved = false
    const request = vi.fn(async (url: string, options?: RequestInit) =>
      url === '/api/wishlist'
        ? json(moved ? [] : [wish])
        : url === '/api/collection'
          ? ((moved = true), json({ id: 42, name: wish.name, mediaType: 1 }))
          : json([]),
    )
    vi.stubGlobal('fetch', request)
    const dialog = await open(locale, true)
    expect(dialog.findAll('tbody tr')).toHaveLength(1)
    expect(dialog.findAll('.wishlist-row-actions button')).toHaveLength(4)
    await dialog.get('.wishlist-action-add').trigger('click')
    await flushPromises()
    const add = new DOMWrapper(document.querySelector('.item-dialog-add')!)
    expect((add.get('input[name="Name"]').element as HTMLInputElement).value).toBe(wish.name)
    expect((add.get('select[name="MediaFormat"]').element as HTMLSelectElement).value).toBe('6')
    expect(add.find('input[name="IsCollection"]').exists()).toBe(false)
    await add.get('form').trigger('submit')
    await flushPromises()
    const call = request.mock.calls.find(([url]) => url === '/api/collection')!
    expect(JSON.parse(call[1]!.body as string)).toMatchObject({
      Name: wish.name,
      WishlistId: 1,
      MediaFormat: 6,
      Info: 'My notes',
    })
    expect(document.querySelector('.wishlist-dialog')).not.toBeNull()
    expect(dialog.findAll('tbody tr')).toHaveLength(0)
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(dialog.get('.wishlist-add-actions > button').element),
    )
    expect(document.querySelector('.wishlist-dialog')).not.toBeNull()
  },
)
it('keeps the nested search field accessible when a wishlist is already open', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json([])))
  const dialog = await open('fi', true)
  await dialog.get('.wishlist-add-actions .tmdb-add-button').trigger('click')
  await flushPromises()
  const input = document.querySelector('input[name="TmdbQuery"]')!
  expect(input).not.toBeNull()
  await vi.waitFor(() => expect(input.closest('[aria-hidden="true"]')).toBeNull())
})
it('retains the wishlist row and dialog when collection creation fails', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      url === '/api/wishlist'
        ? json([wish])
        : json({ code: 'collection_duplicate', name: wish.name }, 409),
    ),
  )
  const dialog = await open()
  await dialog.get('.wishlist-action-add').trigger('click')
  await flushPromises()
  await new DOMWrapper(document.querySelector('.item-dialog-add')!).get('form').trigger('submit')
  await flushPromises()
  expect(dialog.findAll('tbody tr')).toHaveLength(1)
  expect(document.querySelector('.item-dialog-add')).not.toBeNull()
})
it('edits wishlist information without changing collection data', async () => {
  const request = vi.fn(async (url: string, options?: RequestInit) =>
    url === '/api/wishlist' ? json([wish]) : json({ ...wish, name: 'Updated wish' }),
  )
  vi.stubGlobal('fetch', request)
  const dialog = await open()
  await dialog.get('.wishlist-action-edit').trigger('click')
  await flushPromises()
  const edit = new DOMWrapper(document.querySelector('.wishlist-item-dialog')!)
  expect((edit.get('input[name="WishName"]').element as HTMLInputElement).value).toBe(wish.name)
  await edit.get('input[name="WishName"]').setValue('Updated wish')
  await edit.get('form').trigger('submit')
  await flushPromises()
  const call = request.mock.calls.find(([url]) => url === '/api/wishlist/1')!
  expect(call[1]!.method).toBe('PUT')
  expect(JSON.parse(call[1]!.body as string)).toMatchObject({
    name: 'Updated wish',
    mediaFormat: 6,
  })
  expect(request.mock.calls.some(([url]) => url === '/api/collection')).toBe(false)
})
it('requires confirmation before deleting a wish', async () => {
  const request = vi.fn(async (url: string, options?: RequestInit) =>
    options?.method === 'DELETE' ? new Response(null, { status: 204 }) : json([wish]),
  )
  vi.stubGlobal('fetch', request)
  const dialog = await open()
  await dialog.get('.wishlist-action-remove').trigger('click')
  await flushPromises()
  expect(request.mock.calls.some(([, options]) => options?.method === 'DELETE')).toBe(false)
  await new DOMWrapper(document.body).get('.collection-delete-confirm').trigger('click')
  await flushPromises()
  expect(
    request.mock.calls.some(
      ([url, options]) => url === '/api/wishlist/1' && options?.method === 'DELETE',
    ),
  ).toBe(true)
})
it.each(['fi', 'en'])(
  'shows specific wishlist conflicts without closing the form (%s)',
  async (locale) => {
    let code = 'duplicate'
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, options?: RequestInit) =>
        options?.method === 'POST' ? json({ code }, 409) : json([]),
      ),
    )
    const dialog = await open(locale)
    await dialog.get('.wishlist-add-actions > button').trigger('click')
    await flushPromises()
    const form = new DOMWrapper(document.querySelector('.wishlist-item-dialog')!)
    await form.get('input[name="WishName"]').setValue('My wish')
    for (const conflict of ['duplicate', 'alreadyOwned']) {
      code = conflict
      await form.get('form').trigger('submit')
      await flushPromises()
      const messages = locale === 'fi' ? fi : en
      expect(form.get('[role="alert"]').text()).toBe(
        messages.wishlist[conflict as 'duplicate' | 'alreadyOwned'],
      )
      expect((form.get('input[name="WishName"]').element as HTMLInputElement).value).toBe('My wish')
      expect(useSnackbar().notice.value?.type).toBe('error')
      expect(document.querySelector('.wishlist-item-dialog')).not.toBeNull()
    }
  },
)
it('notifies that another version is already owned after saving a wishlist entry', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, options?: RequestInit) =>
      options?.method === 'POST' ? json({ id: 2, alreadyInCollection: true }, 201) : json([]),
    ),
  )
  const dialog = await open()
  await dialog.get('.wishlist-add-actions > button').trigger('click')
  await flushPromises()
  const form = new DOMWrapper(document.querySelector('.wishlist-item-dialog')!)
  await form.get('input[name="WishName"]').setValue('Another version')
  await form.get('form').trigger('submit')
  await flushPromises()
  expect(useSnackbar().notice.value).toMatchObject({
    messageKey: 'wishlist.ownedOtherVersion',
    type: 'info',
    params: { name: 'Another version' },
  })
})
it.each(['tmdb', 'igdb', 'bgg'] as const)(
  'saves hidden %s metadata to wishlist without importing a collection item',
  async (source) => {
    const result =
      source === 'tmdb'
        ? {
            tmdbId: 603,
            mediaType: 1,
            language: 'fi-FI',
            title: 'Movie',
            overview: 'Hidden overview',
            posterPath: '/poster.jpg',
            genres: [],
          }
        : source === 'igdb'
          ? {
              igdbId: 42,
              title: 'Game',
              overview: 'Hidden overview',
              coverImageId: 'cover',
              platforms: ['Nintendo Switch'],
            }
          : {
              bggId: 13,
              title: 'Board game',
              overview: 'Hidden overview',
              imageUrl: 'https://cf.geekdo-images.com/abc/pic123.jpg',
              sourceUrl: 'https://boardgamegeek.com/boardgame/13',
            }
    let conflict = true
    const request = vi.fn(async (url: string, options?: RequestInit) =>
      url.includes('/search?')
        ? json({ results: [result], page: 1, totalPages: 1 })
        : url.includes('/details?')
          ? json(result)
          : url === '/api/wishlist' && conflict
            ? json({ code: 'duplicate' }, 409)
            : json({ id: 1 }),
    )
    vi.stubGlobal('fetch', request)
    wrapper = mount(CatalogImportDialog, {
      props: {
        category: source === 'tmdb' ? 'movies' : source === 'igdb' ? 'videoGames' : 'boardGames',
        source,
        wishlist: true,
      },
      attachTo: document.body,
      global: { plugins: plugins() },
    })
    await wrapper.get('button').trigger('click')
    await flushPromises()
    const dialog = new DOMWrapper(document.querySelector('.tmdb-dialog')!)
    await dialog.get('input[type="search"]').setValue('Title')
    await dialog.get('.tmdb-search-form').trigger('submit')
    await flushPromises()
    await dialog.get('.tmdb-result').trigger('click')
    await flushPromises()
    expect(dialog.text()).not.toContain('Hidden overview')
    expect(dialog.find('input[name="IsCollection"]').exists()).toBe(false)
    expect(dialog.find('.source-ratings').exists()).toBe(false)
    if (source === 'igdb') await dialog.get('select[name="Platform"]').setValue('18')
    await dialog.get('.tmdb-import-form').trigger('submit')
    await flushPromises()
    expect(dialog.text()).toContain(fi.wishlist.duplicate)
    expect(useSnackbar().notice.value?.messageKey).toBe('wishlist.duplicate')
    expect(document.querySelector('.tmdb-dialog')).not.toBeNull()
    conflict = false
    await dialog.get('.tmdb-import-form').trigger('submit')
    await flushPromises()
    const call = request.mock.calls.find(([url]) => url === '/api/wishlist')!
    expect(JSON.parse(call[1]!.body as string)).toMatchObject({ source, metadata: result })
    expect(request.mock.calls.some(([url]) => url === `/api/${source}/import`)).toBe(false)
  },
)
