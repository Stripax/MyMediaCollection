import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mount, DOMWrapper, flushPromises, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import WishlistDialog from '../WishlistDialog.vue'
import CatalogImportDialog from '../CatalogImportDialog.vue'
import { catalogPresence } from '../../models/catalogPresence'
import type { TmdbResult } from '../../models/tmdb'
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
    global: {
      plugins: plugins(locale),
      stubs: { transition: !realTransitions, 'transition-group': false },
    },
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
        : url === '/api/collection' && options?.method === 'POST'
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
    const call = request.mock.calls.find(
      ([url, options]) => url === '/api/collection' && options?.method === 'POST',
    )!
    expect(JSON.parse(call[1]!.body as string)).toMatchObject({
      Name: wish.name,
      WishlistId: 1,
      MediaFormat: 6,
      Info: 'My notes',
    })
    expect(document.querySelector('.wishlist-dialog')).not.toBeNull()
    await vi.waitFor(() => expect(dialog.findAll('tbody tr')).toHaveLength(0))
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
  expect(
    request.mock.calls.some(
      ([url, options]) => url.startsWith('/api/collection') && options?.method === 'PUT',
    ),
  ).toBe(false)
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
      expect(useSnackbar().notice.value?.type).toBe(
        conflict === 'alreadyOwned' ? 'warning' : 'error',
      )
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
    type: 'warning',
    params: { name: 'Another version' },
  })
})
it.each([1, 3])(
  'opens the exact owned version from a wishlist tag and refreshes after editing (category %s)',
  async (mediaType) => {
    const isGame = mediaType === 3
    const source = isGame ? 'igdb' : 'tmdb'
    const wished = {
      ...wish,
      mediaType,
      source,
      metadata: { [source + 'Id']: 14, title: 'Wishlist title' },
    }
    let owned = {
      ...wish,
      id: 44,
      name: 'A different localized title',
      mediaType,
      [source + 'Id']: 14,
      mediaFormat: isGame ? null : 2,
      platform: isGame ? 1 : null,
      versions: [
        {
          id: 0,
          mediaFormat: isGame ? null : 2,
          platform: isGame ? 1 : null,
          info: 'Original notes',
        },
        {
          id: 7,
          mediaFormat: isGame ? null : 1,
          platform: isGame ? 2 : null,
          info: 'Second version notes',
        },
      ],
    }
    const request = vi.fn(async (url: string, options?: RequestInit) => {
      if (url === '/api/wishlist') return json([wished])
      if (url === '/api/collection') return json([owned])
      if (url === '/api/collection/44' && options?.method === 'PUT') {
        owned = {
          ...owned,
          versions: owned.versions.map((version) =>
            version.id === 7 ? { ...version, info: 'Edited version notes' } : version,
          ),
        }
        return json(owned)
      }
      return json([])
    })
    vi.stubGlobal('fetch', request)
    const dialog = await open('fi', true)
    const tags = dialog.findAll('.wishlist-owned-tag')
    expect(tags).toHaveLength(2)
    expect(tags[0]!.text()).toContain(isGame ? 'Xbox' : 'Blu-ray')
    expect(tags[1]!.text()).toContain(isGame ? 'Xbox 360' : 'DVD')
    await tags[1]!.trigger('click')
    await flushPromises()
    const editor = new DOMWrapper(document.querySelector('.item-dialog-edit')!)
    expect((editor.get('select[name="VersionId"]').element as HTMLSelectElement).value).toBe('7')
    expect((editor.get('textarea[name="Info"]').element as HTMLTextAreaElement).value).toBe(
      'Second version notes',
    )
    await editor.get('textarea[name="Info"]').setValue('Edited version notes')
    await editor.get('form').trigger('submit')
    await flushPromises()
    const saved = request.mock.calls.find(
      ([url, options]) => url === '/api/collection/44' && options?.method === 'PUT',
    )!
    expect(JSON.parse(saved[1]!.body as string)).toMatchObject({
      VersionId: 7,
      Info: 'Edited version notes',
    })
    await vi.waitFor(() => expect(document.querySelector('.item-dialog-edit')).toBeNull())
    expect(document.querySelector('.wishlist-dialog')).not.toBeNull()
    expect(dialog.findAll('.wishlist-owned-tag')).toHaveLength(2)
  },
)
it.each(
  (['tmdb', 'igdb', 'bgg', 'discogs'] as const).flatMap((source) =>
    (['fi', 'en'] as const).map((locale) => ({ source, locale })),
  ),
)(
  'marks wished and owned search results for $source ($locale) and refreshes on a new search',
  async ({ source, locale }) => {
    const mediaType = { tmdb: 1, igdb: 3, bgg: 4, discogs: 5 }[source]
    const result = (id: number) => ({
      [source + 'Id']: id,
      title: `Result ${id}`,
      originalTitle: `Original ${id}`,
      artist: 'Artist',
      platforms: [],
      releaseDate: null,
    })
    let cleared = false
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/search?'))
          return json({ results: [1, 2, 3, 4].map(result), page: 1, totalPages: 1 })
        if (url === '/api/wishlist')
          return json(
            cleared
              ? []
              : [1, 3].map((id) => ({
                  ...wish,
                  id,
                  mediaType,
                  name: 'Renamed wish',
                  source,
                  metadata: result(id),
                })),
          )
        if (url === '/api/collection')
          return json(
            cleared
              ? []
              : [2, 3].map((id) => ({
                  id,
                  mediaType,
                  name: 'Renamed owned item',
                  mediaFormat: 1,
                  info: null,
                  [source + 'Id']: id,
                  music: source === 'discogs' ? result(id) : null,
                })),
          )
        return json([])
      }),
    )
    wrapper = mount(CatalogImportDialog, {
      props: {
        source,
        category:
          source === 'tmdb'
            ? 'movies'
            : source === 'igdb'
              ? 'videoGames'
              : source === 'bgg'
                ? 'boardGames'
                : 'music',
        wishlist: true,
      },
      attachTo: document.body,
      global: { plugins: plugins(locale) },
    })
    await wrapper.get('button').trigger('click')
    await flushPromises()
    const dialog = new DOMWrapper(document.querySelector('.tmdb-dialog')!)
    await dialog.get('input[type="search"]').setValue('Results')
    await dialog.get('.tmdb-search-form').trigger('submit')
    await flushPromises()
    const rows = dialog.findAll('.tmdb-result')
    const messages = locale === 'fi' ? fi : en
    expect(rows[0]!.get('.catalog-presence-wished').text()).toBe(messages.wishlist.onWishlist)
    expect(rows[0]!.find('.catalog-presence-owned').exists()).toBe(false)
    expect(rows[1]!.get('.catalog-presence-owned').text()).toBe(messages.wishlist.inCollection)
    expect(rows[1]!.find('.catalog-presence-wished').exists()).toBe(false)
    expect(rows[2]!.findAll('.catalog-presence-badge')).toHaveLength(2)
    expect(rows[3]!.findAll('.catalog-presence-badge')).toHaveLength(0)
    expect(rows.every((row) => !row.attributes('disabled'))).toBe(true)
    cleared = true
    await dialog.get('.tmdb-search-form').trigger('submit')
    await flushPromises()
    expect(dialog.findAll('.catalog-presence-badge')).toHaveLength(0)
  },
)
it('keeps search usable and reports when wishlist status cannot be checked', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      url.includes('/search?')
        ? json({
            results: [{ tmdbId: 1, title: 'Movie', originalTitle: 'Movie' }],
            page: 1,
            totalPages: 1,
          })
        : json({}, 503),
    ),
  )
  wrapper = mount(CatalogImportDialog, {
    props: { category: 'movies', wishlist: true },
    attachTo: document.body,
    global: { plugins: plugins() },
  })
  await wrapper.get('button').trigger('click')
  await flushPromises()
  const dialog = new DOMWrapper(document.querySelector('.tmdb-dialog')!)
  await dialog.get('input[type="search"]').setValue('Movie')
  await dialog.get('.tmdb-search-form').trigger('submit')
  await flushPromises()
  expect(dialog.text()).toContain(fi.wishlist.presenceUnavailable)
  expect(dialog.findAll('.tmdb-result')).toHaveLength(1)
  expect(dialog.findAll('.catalog-presence-badge')).toHaveLength(0)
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
    let conflictCode = 'duplicate'
    const request = vi.fn(async (url: string, options?: RequestInit) =>
      url.includes('/search?')
        ? json({ results: [result], page: 1, totalPages: 1 })
        : url.includes('/details?')
          ? json(result)
          : url === '/api/wishlist' && conflict
            ? json({ code: conflictCode }, 409)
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
    conflictCode = 'alreadyOwned'
    await dialog.get('.tmdb-import-form').trigger('submit')
    await flushPromises()
    expect(useSnackbar().notice.value).toMatchObject({
      messageKey: 'wishlist.alreadyOwned',
      type: 'warning',
    })
    conflict = false
    await dialog.get('.tmdb-import-form').trigger('submit')
    await flushPromises()
    const call = request.mock.calls.find(
      ([url, options]) => url === '/api/wishlist' && options?.method === 'POST',
    )!
    expect(JSON.parse(call[1]!.body as string)).toMatchObject({ source, metadata: result })
    expect(request.mock.calls.some(([url]) => url === `/api/${source}/import`)).toBe(false)
  },
)
it('matches normalized manual and translated names while separating categories and provider IDs', () => {
  const result = { tmdbId: 1, title: 'Jaws', originalTitle: 'Jaws' } as TmdbResult
  expect(catalogPresence(result, 1, [{ ...wish, name: '  JAWS  ' }], []).wished).toBe(true)
  expect(catalogPresence(result, 2, [{ ...wish, name: 'Jaws' }], []).wished).toBe(false)
  expect(
    catalogPresence(
      result,
      1,
      [],
      [{ ...wish, name: 'Tappajahai', localizedTitles: { en: 'Jaws' } }],
    ).owned,
  ).toBe(true)
  expect(catalogPresence(result, 1, [], [{ ...wish, name: 'Jaws', tmdbId: 2 }]).owned).toBe(false)
  expect(
    catalogPresence(result, 1, [], [{ ...wish, name: 'Jaws', isCollection: true }]).owned,
  ).toBe(false)
})
it.each([
  ['delete', false],
  ['transfer', false],
  ['delete', true],
] as const)(
  'slides a row out on %s and then closes its gap (reduced motion: %s)',
  async (operation, reducedMotion) => {
    const styles = document.createElement('style')
    styles.textContent =
      '.collection-row-enter-active, .collection-row-leave-active { transition-property: opacity; transition-duration: 0.32s; }'
    document.head.append(styles)
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: reducedMotion }))
    let removed = false
    const first = { ...wish, id: 2, name: 'First wish' }
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, options?: RequestInit) => {
        if (url === '/api/wishlist') return json(removed ? [wish] : [first, wish])
        if (options?.method === 'DELETE') {
          removed = true
          return new Response(null, { status: 204 })
        }
        if (url === '/api/collection' && options?.method === 'POST') {
          removed = true
          return json({ id: 42, name: first.name, mediaType: 1 })
        }
        return json([])
      }),
    )
    try {
      const dialog = await open('fi', true)
      await vi.waitFor(() =>
        expect(dialog.find('.collection-row-enter-active').exists()).toBe(false),
      )
      const departing = dialog.findAll('tbody tr')[0]!.element as HTMLElement
      const remaining = dialog.findAll('tbody tr')[1]!.element as HTMLElement
      vi.spyOn(remaining, 'getBoundingClientRect').mockImplementation(
        () => new DOMRect(0, departing.isConnected ? 80 : 0, 800, 80),
      )
      const cancel = vi.fn()
      const animate = vi.fn().mockReturnValue({ cancel, onfinish: null })
      Object.defineProperty(remaining, 'animate', { value: animate, configurable: true })
      if (operation === 'delete') {
        await new DOMWrapper(departing).get('.wishlist-action-remove').trigger('click')
        await flushPromises()
        await new DOMWrapper(document.body).get('.collection-delete-confirm').trigger('click')
      } else {
        await new DOMWrapper(departing).get('.wishlist-action-add').trigger('click')
        await flushPromises()
        await new DOMWrapper(document.querySelector('.item-dialog-add')!)
          .get('form')
          .trigger('submit')
      }
      await flushPromises()
      expect(departing.classList.contains('collection-row-leave-active')).toBe(true)
      expect(departing.isConnected).toBe(true)
      expect(departing.inert).toBe(true)
      expect(animate).not.toHaveBeenCalled()
      await vi.waitFor(() => expect(departing.isConnected).toBe(false))
      if (reducedMotion) expect(animate).not.toHaveBeenCalled()
      else {
        expect(animate).toHaveBeenCalledWith(
          [{ transform: 'translateY(80px)' }, { transform: 'translateY(0)' }],
          expect.objectContaining({ duration: 240 }),
        )
        wrapper!.unmount()
        expect(cancel).toHaveBeenCalled()
      }
    } finally {
      styles.remove()
    }
  },
)
it('slides a new wish in while preserving the row when another desired format is added', async () => {
  let additions = 0
  const second = { ...wish, id: 2, mediaFormat: 2 }
  const added = { ...wish, id: 3, name: 'New wish' }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, options?: RequestInit) => {
      if (url === '/api/wishlist' && options?.method === 'POST') {
        additions++
        return json(additions === 1 ? added : second, 201)
      }
      if (url === '/api/wishlist')
        return json(
          additions === 2 ? [second, added, wish] : additions === 1 ? [added, wish] : [wish],
        )
      return json([])
    }),
  )
  const dialog = await open()
  const row = dialog.get('tbody tr').element
  expect(row.classList.contains('collection-row-enter-active')).toBe(true)
  await vi.waitFor(() => expect(row.classList.contains('collection-row-enter-active')).toBe(false))
  async function add(name: string) {
    await dialog.get('.wishlist-add-actions > button').trigger('click')
    await flushPromises()
    const form = new DOMWrapper(document.querySelector('.wishlist-item-dialog')!)
    await form.get('input[name="WishName"]').setValue(name)
    await form.get('form').trigger('submit')
    await flushPromises()
  }
  await add(added.name)
  expect(dialog.get('tbody tr[data-wish-id="3"]').classes()).toContain(
    'collection-row-enter-active',
  )
  await vi.waitFor(() => expect(dialog.find('.collection-row-enter-active').exists()).toBe(false))
  await add(wish.name)
  expect(dialog.get('tbody tr').element).toBe(row)
  expect(dialog.find('.collection-row-leave-active').exists()).toBe(false)
  expect(dialog.findAll('.wishlist-desired-tag')).toHaveLength(2)
})
it('recognizes boxed movie members by ID or normalized member name, without treating the box title as a member', () => {
  const box = {
    ...wish,
    isCollection: true,
    name: 'Movie box',
    collectionContents: [{ name: 'Tappajahai', tmdbId: 1 }, { name: 'Manual member' }],
  }
  expect(catalogPresence({ tmdbId: 1, title: 'Jaws' } as TmdbResult, 1, [], [box]).owned).toBe(true)
  expect(
    catalogPresence({ tmdbId: 2, title: '  MANUAL member ' } as TmdbResult, 1, [], [box]).owned,
  ).toBe(true)
  expect(catalogPresence({ tmdbId: 2, title: 'Movie box' } as TmdbResult, 1, [], [box]).owned).toBe(
    false,
  )
})
it('shows a boxed movie owned-format tag that opens the actual box editor', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      url === '/api/wishlist'
        ? json([{ ...wish, source: 'tmdb', metadata: { tmdbId: 1, title: 'Member' } }])
        : json([
            {
              ...wish,
              id: 44,
              name: 'Box title',
              mediaFormat: 2,
              isCollection: true,
              collectionContents: [{ name: 'Other localized name', tmdbId: 1 }],
            },
          ]),
    ),
  )
  const dialog = await open()
  expect(dialog.get('.wishlist-owned-tag').text()).toContain('Blu-ray')
  await dialog.get('.wishlist-owned-tag').trigger('click')
  await flushPromises()
  const editor = new DOMWrapper(document.querySelector('.item-dialog-edit')!)
  expect((editor.get('input[name="Name"]').element as HTMLInputElement).value).toBe('Box title')
})
it('preserves cached TV details and transfers the series with the correct category and wishlist ID', async () => {
  const series = {
    ...wish,
    mediaType: 2,
    source: 'tmdb',
    metadata: {
      tmdbId: 101,
      mediaType: 2,
      title: 'Cached series',
      originalTitle: 'Cached series',
      language: 'fi-FI',
      overview: 'Cached series overview',
      posterPath: null,
      releaseDate: '2004-01-01',
      numberOfSeasons: 2,
      numberOfEpisodes: 20,
      seasons: [
        { seasonNumber: 1, name: 'Season 1', episodeCount: 10 },
        { seasonNumber: 2, name: 'Season 2', episodeCount: 10 },
      ],
    },
  }
  let moved = false
  const request = vi.fn(async (url: string, options?: RequestInit) => {
    if (url === '/api/wishlist') return json(moved ? [] : [series])
    if (url === '/api/tmdb/import' && options?.method === 'POST') {
      moved = true
      return json({ id: 42, name: series.name, mediaType: 2 })
    }
    return json([])
  })
  vi.stubGlobal('fetch', request)
  const dialog = await open('fi', true)
  await dialog.get('.wishlist-action-add').trigger('click')
  await flushPromises()
  const form = new DOMWrapper(document.querySelector('.tmdb-dialog')!)
  expect(form.get('.tmdb-selected').text()).toContain('Cached series overview')
  expect(
    form.find('.tv-season-ownership').exists() || form.text().includes('Omistetut kaudet'),
  ).toBe(true)
  await form.get('.tmdb-import-form').trigger('submit')
  await flushPromises()
  const call = request.mock.calls.find(([url]) => url === '/api/tmdb/import')!
  expect(JSON.parse(call[1]!.body as string)).toMatchObject({
    tmdbId: 101,
    item: { mediaType: 2, wishlistId: 1, mediaFormat: 6 },
  })
  await vi.waitFor(() => expect(dialog.findAll('tbody tr')).toHaveLength(0))
})
it.each([1, 3])(
  'groups wished variants on one row and selects the correct variant for transfer (category %s)',
  async (mediaType) => {
    const first = {
      ...wish,
      mediaType,
      mediaFormat: mediaType === 3 ? null : 1,
      platform: mediaType === 3 ? 1 : null,
    }
    const second = {
      ...first,
      id: 2,
      mediaFormat: mediaType === 3 ? null : 2,
      platform: mediaType === 3 ? 2 : null,
    }
    let moved = false
    const request = vi.fn(async (url: string, options?: RequestInit) => {
      if (url === '/api/wishlist') return json(moved ? [first] : [first, second])
      if (url === '/api/collection' && options?.method === 'POST') {
        moved = true
        return json({ id: 42, name: first.name, mediaType })
      }
      return json([])
    })
    vi.stubGlobal('fetch', request)
    const dialog = await open()
    expect(dialog.findAll('tbody tr')).toHaveLength(1)
    expect(dialog.get('tbody td:nth-child(3)').text()).toBe('Monta')
    const tags = dialog.findAll('.wishlist-desired-tag')
    expect(tags).toHaveLength(2)
    expect(tags[1]!.text()).toBe(mediaType === 3 ? 'Xbox 360' : 'Blu-ray')
    await tags[1]!.trigger('click')
    await dialog.get('.wishlist-action-add').trigger('click')
    await flushPromises()
    const form = new DOMWrapper(document.querySelector('.item-dialog-add')!)
    await form.get('form').trigger('submit')
    await flushPromises()
    const call = request.mock.calls.find(
      ([url, options]) => url === '/api/collection' && options?.method === 'POST',
    )!
    expect(JSON.parse(call[1]!.body as string)).toMatchObject({
      WishlistId: 2,
      ...(mediaType === 3 ? { Platform: 2 } : { MediaFormat: 2 }),
    })
    expect(dialog.findAll('tbody tr')).toHaveLength(1)
    expect(dialog.get('tbody td:nth-child(3)').text()).toBe(mediaType === 3 ? 'Xbox' : 'DVD')
  },
)
