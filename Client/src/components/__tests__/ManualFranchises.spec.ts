import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import CollectionItemDialog from '../CollectionItemDialog.vue'
import CollectionTable from '../CollectionTable.vue'
import IgdbImportDialog from '../IgdbImportDialog.vue'
import { useSnackbar } from '../../composables/useSnackbar'
import fi from '../../lang/fi.json'
import en from '../../lang/en.json'
import type { CollectionItem } from '../../models/collection'
let wrapper: VueWrapper | undefined
const group = { source: 'IGDB' as const, id: 99, name: 'Deus Ex' }
const local = { source: 'LOCAL' as const, id: 1, name: 'Deus Ex' }
const base: CollectionItem = {
  id: 5,
  name: 'Deus Ex: Human Revolution',
  mediaType: 3,
  platform: 18,
  isPhysical: true,
  mediaFormat: null,
  info: 'Notes',
  igdbId: 8200,
  sourceMetadata: {
    source: 'IGDB',
    title: 'Deus Ex: Human Revolution',
    originalTitle: null,
    overview: 'Summary',
    releaseDate: '2011-01-01',
    language: null,
    platforms: ['Nintendo Switch'],
    fetchedAt: null,
    groups: [],
  },
}
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status })
const plugins = (locale = 'fi') => [createI18n({ legacy: false, locale, messages: { fi, en } })]
beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
})
async function typeGame(dialog: DOMWrapper<Element>, name: string) {
  const input = dialog.get('input[name="GameFranchise"]')
  ;(input.element as HTMLInputElement).focus()
  await flushPromises()
  await input.setValue(name)
  await flushPromises()
}
afterEach(() => {
  wrapper?.unmount()
  useSnackbar().dismiss()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

it.each(['fi', 'en'])(
  'selects an existing franchise while editing a game with missing IGDB membership in %s',
  async (locale) => {
    const request = vi.fn(async (path: string, _options?: RequestInit) =>
      path.startsWith('/api/catalog-groups')
        ? json([group])
        : json({ ...base, manualGroups: [group] }),
    )
    vi.stubGlobal('fetch', request)
    wrapper = mount(CollectionItemDialog, {
      props: { item: base },
      attachTo: document.body,
      global: { plugins: plugins(locale), stubs: { transition: false } },
    })
    await wrapper.get('.collection-edit-button').trigger('click')
    await flushPromises()
    const dialog = new DOMWrapper(document.querySelector<HTMLElement>('[role="dialog"]')!)
    await typeGame(dialog, 'Deus')
    await flushPromises()
    await new DOMWrapper(document.body)
      .get('[role="option"][data-value="IGDB:99"]')
      .trigger('click')
    await flushPromises()
    await dialog.get('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper!.emitted('saved')).toHaveLength(1))
    const update = request.mock.calls.find(([path]) => path === '/api/collection/5')!
    expect(JSON.parse(update[1]!.body as string).ManualGroups).toEqual([group])
  },
)

it('creates a new franchise only when saving a manually added title', async () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  const request = vi.fn(async (path: string, _options?: RequestInit) =>
    path.startsWith('/api/catalog-groups') ? json([]) : json({ id: 9 }),
  )
  vi.stubGlobal('fetch', request)
  wrapper = mount(CollectionItemDialog, {
    props: { category: 'movies' },
    attachTo: document.body,
    global: { plugins: plugins(), stubs: { transition: false } },
  })
  await wrapper.get('.collection-add-button').trigger('click')
  await flushPromises()
  const dialog = new DOMWrapper(document.querySelector<HTMLElement>('[role="dialog"]')!)
  await dialog.get('input[name="Name"]').setValue('Manual movie')
  expect(dialog.find('.manual-franchise-add').exists()).toBe(false)
  ;(dialog.get('input[name="MovieSeries"]').element as HTMLInputElement).focus()
  await flushPromises()
  await dialog.get('input[name="MovieSeries"]').setValue('My movie series')
  await flushPromises()
  expect(dialog.get('.manual-franchise-add').text()).toBe(fi.manualFranchises.movie.add)
  expect(request.mock.calls.some(([path]) => path === '/api/collection')).toBe(false)
  await dialog.get('form').trigger('submit')
  await vi.waitFor(() => expect(wrapper!.emitted('saved')).toHaveLength(1))
  expect(
    JSON.parse(request.mock.calls.find(([path]) => path === '/api/collection')![1]!.body as string)
      .ManualGroups,
  ).toEqual([{ name: 'My movie series' }])
})

it('removes a manual membership from an existing title while leaving provider metadata intact', async () => {
  const request = vi.fn().mockResolvedValue(json(base))
  vi.stubGlobal('fetch', request)
  wrapper = mount(CollectionItemDialog, {
    props: { item: { ...base, manualGroups: [group] } },
    attachTo: document.body,
    global: { plugins: plugins(), stubs: { transition: false } },
  })
  await wrapper.get('.collection-edit-button').trigger('click')
  await flushPromises()
  const dialog = new DOMWrapper(document.querySelector<HTMLElement>('[role="dialog"]')!)
  await dialog.get('.manual-franchise-selections button').trigger('click')
  await dialog.get('form').trigger('submit')
  await vi.waitFor(() => expect(wrapper!.emitted('saved')).toHaveLength(1))
  const update = request.mock.calls.find(([path]) => path === '/api/collection/5')!
  expect(JSON.parse(update[1].body).ManualGroups).toEqual([])
  expect(JSON.parse(update[1].body).SourceMetadata).toBeUndefined()
})

it('adds a custom franchise in the IGDB import form', async () => {
  const game = {
    igdbId: 8200,
    title: base.name,
    overview: 'Summary',
    releaseDate: null,
    coverImageId: null,
    platforms: ['Nintendo Switch'],
    groups: [],
  }
  const request = vi.fn(async (path: string, _options?: RequestInit) =>
    path.includes('/search?')
      ? json({ page: 1, hasNextPage: false, results: [game] })
      : path.includes('/catalog-groups')
        ? json([])
        : json({ ...base, manualGroups: [local] }),
  )
  vi.stubGlobal('fetch', request)
  wrapper = mount(IgdbImportDialog, {
    attachTo: document.body,
    global: { plugins: plugins(), stubs: { transition: false } },
  })
  await wrapper.get('.igdb-add-button').trigger('click')
  await flushPromises()
  const dialog = new DOMWrapper(document.querySelector<HTMLElement>('[role="dialog"]')!)
  await dialog.get('input[name="IgdbQuery"]').setValue(base.name)
  await dialog.get('.tmdb-search-form').trigger('submit')
  await flushPromises()
  await dialog.get('.tmdb-result').trigger('click')
  await typeGame(dialog, 'Deus Ex')
  expect(new DOMWrapper(document.body).get('[role="option"][data-value="new"]').text()).toBe(
    fi.manualFranchises.game.create,
  )
  await dialog.get('select[name="Platform"]').setValue('18')
  await dialog.get('input[name="IsPhysical"]').setValue(true)
  await dialog.get('.tmdb-import-form').trigger('submit')
  await vi.waitFor(() => expect(wrapper!.emitted('saved')).toHaveLength(1))
  expect(
    JSON.parse(request.mock.calls.find(([path]) => path === '/api/igdb/import')![1]!.body as string)
      .item.manualGroups,
  ).toEqual([{ name: 'Deus Ex' }])
})

it.each(['fi', 'en'])(
  'prefills IGDB membership and shows Add only for a different name in %s',
  async (locale) => {
    const request = vi.fn(async (path: string, _options?: RequestInit) =>
      path.includes('/catalog-groups')
        ? json([group, { source: 'TMDB', id: 2, name: 'Movie collection' }])
        : json(base),
    )
    vi.stubGlobal('fetch', request)
    wrapper = mount(CollectionItemDialog, {
      props: { item: { ...base, sourceMetadata: { ...base.sourceMetadata!, groups: [group] } } },
      attachTo: document.body,
      global: { plugins: plugins(locale) },
    })
    await wrapper.get('.collection-edit-button').trigger('click')
    await flushPromises()
    const dialog = new DOMWrapper(document.querySelector('[role="dialog"]')!)
    expect((dialog.get('input[name="GameFranchise"]').element as HTMLInputElement).value).toBe(
      group.name,
    )
    expect(dialog.find('.manual-franchise-add').exists()).toBe(false)
    await typeGame(dialog, 'My Deus Ex franchise')
    expect(dialog.get('.manual-franchise-add').text()).toBe(
      (locale === 'fi' ? fi : en).manualFranchises.game.add,
    )
    await typeGame(dialog, group.name)
    expect(dialog.find('.manual-franchise-add').exists()).toBe(false)
    await typeGame(dialog, '')
    expect(dialog.find('.manual-franchise-add').exists()).toBe(false)
    expect(document.querySelector('[role="option"][data-value="TMDB:2"]')).toBeNull()
    await typeGame(dialog, 'My Deus Ex franchise')
    await dialog.get('form').trigger('submit')
    await flushPromises()
    const update = request.mock.calls.find(([path]) => path === '/api/collection/5')!
    expect(JSON.parse(update[1]!.body as string).ManualGroups).toEqual([
      { name: 'My Deus Ex franchise' },
    ])
  },
)

it('links an owned title from the franchise browser and refreshes its tag, filter and member list', async () => {
  const existing = {
    ...base,
    id: 6,
    name: 'Deus Ex',
    igdbId: 3,
    sourceMetadata: { ...base.sourceMetadata!, groups: [group] },
  }
  const request = vi.fn(async (path: string, _options?: RequestInit) =>
    path.includes('/franchises/')
      ? json({ page: 1, hasNextPage: false, results: [] })
      : json({ ...base, manualGroups: [group] }),
  )
  vi.stubGlobal('fetch', request)
  vi.stubGlobal('scrollTo', vi.fn())
  wrapper = mount(CollectionTable, {
    props: { items: [existing, base], category: 'videoGames', loading: false, error: false },
    attachTo: document.body,
    global: { plugins: plugins(), stubs: { transition: false, 'transition-group': false } },
  })
  await wrapper.get('tr[data-item-id="6"] .catalog-group-open-button').trigger('click')
  await vi.waitFor(() => expect(document.querySelector('.manual-franchise-link')).not.toBeNull())
  const dialog = new DOMWrapper(document.querySelector<HTMLElement>('.catalog-group-dialog')!)
  await dialog.get('select[name="LinkFranchiseItem"]').setValue('5')
  await dialog.get('.manual-franchise-link > button').trigger('click')
  await vi.waitFor(() => expect(wrapper!.emitted('changed')).toHaveLength(1))
  expect(
    JSON.parse(
      request.mock.calls.find(([path]) => path === '/api/collection/5/catalog-groups')![1]!
        .body as string,
    ),
  ).toEqual({ source: 'IGDB', id: 99 })
  await wrapper.setProps({ items: [existing, { ...base, manualGroups: [group] }] })
  expect(wrapper.get('tr[data-item-id="5"] .catalog-group-badge').text()).toBe('Deus Ex')
  expect(dialog.findAll('.catalog-group-member-name')).toHaveLength(2)
  await dialog.get('.item-dialog-cancel').trigger('click')
  await wrapper.get('.collection-filters-toggle').trigger('click')
  await wrapper.get('select[name="FilterGroup"]').setValue('IGDB:99')
  expect(wrapper.findAll('tbody tr[data-item-id]:not([aria-hidden="true"])')).toHaveLength(2)
})

it('shows a custom franchise tag and opens its local member browser without a provider request', async () => {
  vi.stubGlobal('scrollTo', vi.fn())
  const request = vi.fn()
  vi.stubGlobal('fetch', request)
  wrapper = mount(CollectionTable, {
    props: {
      items: [{ ...base, manualGroups: [local] }],
      category: 'videoGames',
      loading: false,
      error: false,
    },
    attachTo: document.body,
    global: { plugins: plugins(), stubs: { transition: false, 'transition-group': false } },
  })
  await wrapper.get('.catalog-group-open-button').trigger('click')
  await vi.waitFor(() => expect(document.querySelector('.catalog-group-dialog')).not.toBeNull())
  expect(document.querySelector('.catalog-group-members')?.textContent).toContain(base.name)
  expect(document.querySelector('.catalog-group-edit-button')?.textContent).toBe(
    fi.catalogGroups.edit,
  )
  expect(request).not.toHaveBeenCalled()
})
