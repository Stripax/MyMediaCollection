import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import CollectionTable from '../CollectionTable.vue'
import TmdbCollectionMovies from '../TmdbCollectionMovies.vue'
import IgdbFranchiseGames from '../IgdbFranchiseGames.vue'
import type { CollectionItem } from '../../models/collection'
import { useSnackbar } from '../../composables/useSnackbar'
import fi from '../../lang/fi.json'
import en from '../../lang/en.json'
let wrapper: VueWrapper | undefined
let storage: Map<string, string>
const plugins = () => [createI18n({ legacy: false, locale: 'fi', messages: { fi, en } })]
const globalOptions = () => ({
  plugins: plugins(),
  stubs: { transition: false, 'transition-group': false },
})
const json = (value: unknown) => new Response(JSON.stringify(value))
const movies = [1, 2, 3].map((id) => ({
  tmdbId: id,
  title: `Movie ${id}`,
  originalTitle: `Movie ${id}`,
  mediaType: 1,
  language: 'fi-FI',
  overview: `Summary ${id}`,
  releaseDate: null,
  posterPath: null,
}))
const games = [1, 2, 3, 4].map((id) => ({
  igdbId: id,
  title: `Game ${id}`,
  overview: `Summary ${id}`,
  releaseDate: null,
  coverImageId: null,
  platforms: [],
}))
beforeEach(() => {
  storage = new Map()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  })
  vi.stubGlobal('scrollTo', vi.fn())
})
afterEach(() => {
  wrapper?.unmount()
  useSnackbar().dismiss()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})
async function drag(rows: DOMWrapper<Element>[], from: number, to: number) {
  const transfer = { effectAllowed: '', dropEffect: '', setData: vi.fn(), setDragImage: vi.fn() }
  await rows[from]!.get('.collection-drag-handle').trigger('dragstart', { dataTransfer: transfer })
  await rows[to]!.trigger('dragover', { dataTransfer: transfer })
  expect(rows[to]!.classes()).toContain('collection-entry-drop-target')
  await rows[to]!.trigger('drop', { dataTransfer: transfer })
  await flushPromises()
}

it('reorders owned members, retains selection, appends new members and restores the order after reopening', async () => {
  const group = { source: 'TMDB' as const, id: 99, name: 'Movie series' }
  const items: CollectionItem[] = [1, 2].map((id) => ({
    id,
    name: `Owned ${id}`,
    mediaType: 1,
    mediaFormat: 2,
    info: null,
    manualGroups: [group],
  }))
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation(() => json([])),
  )
  wrapper = mount(CollectionTable, {
    props: { items, category: 'movies', loading: false, error: false },
    attachTo: document.body,
    global: globalOptions(),
  })
  const open = async () => {
    await wrapper!.get('tr[data-item-id="1"] .catalog-group-open-button').trigger('click')
    await vi.waitFor(() => expect(document.querySelector('.catalog-group-dialog')).not.toBeNull())
    return new DOMWrapper(document.querySelector<HTMLElement>('.catalog-group-dialog')!)
  }
  let dialog = await open()
  await drag(dialog.findAll('.catalog-group-member'), 1, 0)
  expect(dialog.findAll('.catalog-group-member-name').map((node) => node.text())).toEqual([
    'Owned 2',
    'Owned 1',
  ])
  expect(dialog.get('[data-related-id="1"]').attributes('aria-pressed')).toBe('true')
  expect(JSON.parse(storage.get('collection-franchise-order:TMDB:99:owned')!)).toEqual([2, 1])
  expect(
    wrapper.findAll('tbody tr[data-item-id]').map((row) => row.attributes('data-item-id')),
  ).toEqual(['1', '2'])
  await wrapper.setProps({ items: [...items, { ...items[0]!, id: 3, name: 'Owned 3' }] })
  expect(dialog.findAll('.catalog-group-member-name').map((node) => node.text())).toEqual([
    'Owned 2',
    'Owned 1',
    'Owned 3',
  ])
  await dialog.get('.item-dialog-cancel').trigger('click')
  await vi.waitFor(() => expect(document.querySelector('.catalog-group-dialog')).toBeNull())
  dialog = await open()
  expect(dialog.findAll('.catalog-group-member-name').map((node) => node.text())).toEqual([
    'Owned 2',
    'Owned 1',
    'Owned 3',
  ])
  await dialog
    .get('.catalog-group-member .collection-drag-handle')
    .trigger('keydown', { key: 'ArrowDown' })
  expect(dialog.findAll('.catalog-group-member-name').map((node) => node.text())).toEqual([
    'Owned 1',
    'Owned 2',
    'Owned 3',
  ])
  await flushPromises()
  expect(document.activeElement).toBe(
    dialog.findAll('.catalog-group-member')[1]!.get('.collection-drag-handle').element,
  )
})

it('remembers the TMDB provider order independently from owned members and other franchises', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation(() => json(movies.slice(0, 2))),
  )
  storage.set('collection-franchise-order:TMDB:99:owned', '[1,2]')
  const create = () =>
    mount(TmdbCollectionMovies, { props: { groupId: 99, items: [] }, global: globalOptions() })
  wrapper = create()
  await flushPromises()
  const rows = () => wrapper!.findAll('.catalog-group-movie-list > li')
  await drag(rows(), 1, 0)
  expect(rows().map((row) => row.attributes('data-movie-id'))).toEqual(['2', '1'])
  expect(storage.get('collection-franchise-order:TMDB:99:owned')).toBe('[1,2]')
  wrapper.unmount()
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation(() => json(movies)),
  )
  wrapper = create()
  await flushPromises()
  expect(rows().map((row) => row.attributes('data-movie-id'))).toEqual(['2', '1', '3'])
  await wrapper.setProps({ groupId: 100 })
  await flushPromises()
  expect(rows().map((row) => row.attributes('data-movie-id'))).toEqual(['1', '2', '3'])
})

it('keeps IGDB orders separate for each page and franchise', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation((path: string) => {
      const page = path.endsWith('page=2') ? 2 : 1
      return json({
        page,
        hasNextPage: page === 1,
        results: page === 1 ? games.slice(0, 2) : games.slice(2),
      })
    }),
  )
  wrapper = mount(IgdbFranchiseGames, {
    props: { groupId: 99, items: [] },
    global: globalOptions(),
  })
  await flushPromises()
  const rows = () => wrapper!.findAll('.catalog-group-catalog-list > li')
  await drag(rows(), 1, 0)
  expect(rows().map((row) => row.attributes('data-game-id'))).toEqual(['2', '1'])
  await wrapper.get('.catalog-group-pagination').findAll('button')[1]!.trigger('click')
  await flushPromises()
  expect(rows().map((row) => row.attributes('data-game-id'))).toEqual(['3', '4'])
  await rows()[0]!.get('.collection-drag-handle').trigger('keydown', { key: 'ArrowDown' })
  expect(rows().map((row) => row.attributes('data-game-id'))).toEqual(['4', '3'])
  await wrapper.get('.catalog-group-pagination').findAll('button')[0]!.trigger('click')
  await flushPromises()
  expect(rows().map((row) => row.attributes('data-game-id'))).toEqual(['2', '1'])
  await wrapper.setProps({ groupId: 100 })
  await flushPromises()
  expect(rows().map((row) => row.attributes('data-game-id'))).toEqual(['1', '2'])
  expect(JSON.parse(storage.get('collection-franchise-order:IGDB:99:games:page:2')!)).toEqual([
    4, 3,
  ])
})

it('still reorders if browser storage is blocked and ignores invalid saved data', async () => {
  const getItem = vi
    .fn()
    .mockReturnValueOnce('["bad",null]')
    .mockImplementation(() => {
      throw new Error('Storage blocked')
    })
  vi.stubGlobal('localStorage', {
    getItem,
    setItem: () => {
      throw new Error('Storage blocked')
    },
  })
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation(() => json(movies.slice(0, 2))),
  )
  wrapper = mount(TmdbCollectionMovies, {
    props: { groupId: 99, items: [] },
    global: globalOptions(),
  })
  await flushPromises()
  expect(wrapper.findAll('li').map((row) => row.attributes('data-movie-id'))).toEqual(['1', '2'])
  await wrapper.get('.collection-drag-handle').trigger('keydown', { key: 'ArrowDown' })
  expect(wrapper.findAll('li').map((row) => row.attributes('data-movie-id'))).toEqual(['2', '1'])
  await wrapper.setProps({ groupId: 100 })
  await flushPromises()
  expect(wrapper.findAll('li').map((row) => row.attributes('data-movie-id'))).toEqual(['1', '2'])
})
