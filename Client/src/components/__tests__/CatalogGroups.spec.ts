import { afterEach, describe, expect, it, vi } from 'vitest'
import { DOMWrapper, mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import CollectionTable from '../CollectionTable.vue'
import { itemCatalogGroups } from '../../models/catalogGroups'
import { useSnackbar } from '../../composables/useSnackbar'
import type { CollectionItem, CollectionSourceMetadata } from '../../models/collection'
import fi from '../../lang/fi.json'
import en from '../../lang/en.json'

const movieGroup = { source: 'TMDB' as const, id: 99, name: 'Dune Collection' }
const gameGroup = { source: 'IGDB' as const, id: 99, name: 'Dune Universe' }
function metadata(title: string, source: 'TMDB' | 'IGDB'): CollectionSourceMetadata {
  return {
    source,
    title,
    originalTitle: null,
    overview: `Description of ${title}`,
    releaseDate: '2024-01-01',
    language: source === 'TMDB' ? 'en-US' : null,
    platforms: [],
    fetchedAt: null,
    groups: [source === 'TMDB' ? movieGroup : gameGroup],
  }
}
const items: CollectionItem[] = [
  {
    id: 1,
    name: 'Dune',
    mediaType: 1,
    mediaFormat: 2,
    info: 'First notes',
    tmdbId: 1,
    posterPath: '/first.jpg',
    sourceMetadata: metadata('Dune', 'TMDB'),
  },
  {
    id: 2,
    name: 'Dune Part Two',
    mediaType: 1,
    mediaFormat: 3,
    info: null,
    tmdbId: 2,
    posterPath: '/second.jpg',
    sourceMetadata: metadata('Dune Part Two', 'TMDB'),
  },
  {
    id: 3,
    name: 'Dune game',
    mediaType: 3,
    mediaFormat: null,
    platform: 4,
    isPhysical: true,
    info: null,
    igdbId: 3,
    coverImageId: 'game',
    sourceMetadata: metadata('Dune game', 'IGDB'),
  },
  { id: 4, name: 'Manual movie', mediaType: 1, mediaFormat: 1, info: null },
]
let wrapper: VueWrapper | undefined
async function setup(locale = 'fi') {
  vi.stubGlobal('scrollTo', vi.fn())
  wrapper = mount(CollectionTable, {
    props: { items, category: 'all', loading: false, error: false },
    attachTo: document.body,
    global: {
      plugins: [createI18n({ legacy: false, locale, messages: { fi, en } })],
      stubs: { transition: false, 'transition-group': false },
    },
  })
  return wrapper
}
afterEach(() => {
  wrapper?.unmount()
  useSnackbar().dismiss()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

describe('owned movie series and franchises', () => {
  it.each(['TMDB', 'IGDB'] as const)(
    'previews missing %s titles without rendering editing fields or saving',
    async (source) => {
      const results = [8, 9].map((id) =>
        source === 'TMDB'
          ? {
              tmdbId: id,
              mediaType: 1,
              title: `Movie ${id}`,
              originalTitle: `Original ${id}`,
              overview: `Missing overview ${id}`,
              releaseDate: '2024-01-01',
              posterPath: `/preview-${id}.jpg`,
              language: 'fi-FI',
            }
          : {
              igdbId: id,
              title: `Game ${id}`,
              overview: `Missing overview ${id}`,
              releaseDate: '2024-01-01',
              coverImageId: `preview_${id}`,
              platforms: ['Nintendo Switch'],
              sourceUrl: `https://www.igdb.com/games/game-${id}`,
            },
      )
      const request = vi
        .fn()
        .mockImplementation(
          async () =>
            new Response(
              JSON.stringify(
                source === 'TMDB' ? results : { page: 1, hasNextPage: false, results },
              ),
            ),
        )
      vi.stubGlobal('fetch', request)
      const table = await setup()
      const ownedId = source === 'TMDB' ? 1 : 3
      await table.get(`tr[data-item-id="${ownedId}"] .catalog-group-open-button`).trigger('click')
      const attribute = source === 'TMDB' ? 'data-movie-id' : 'data-game-id'
      await vi.waitFor(() => expect(document.querySelector(`[${attribute}="8"]`)).not.toBeNull())
      const dialog = new DOMWrapper(document.querySelector<HTMLElement>('.catalog-group-dialog')!)
      expect(dialog.find('input[name="Name"]').exists()).toBe(false)
      for (const id of [8, 9]) {
        await dialog.get(`[${attribute}="${id}"] .catalog-group-preview-name`).trigger('click')
        await vi.waitFor(() =>
          expect(dialog.get('.source-details').text()).toContain(`Missing overview ${id}`),
        )
        const cover = source === 'TMDB' ? `/preview-${id}.jpg` : `/preview_${id}.jpg`
        await vi.waitFor(() =>
          expect(dialog.get('.item-dialog-poster').attributes('src')).toContain(cover),
        )
        expect(dialog.get('.item-dialog-cover-link').attributes('href')).toBe(
          source === 'TMDB'
            ? `https://www.themoviedb.org/movie/${id}`
            : `https://www.igdb.com/games/game-${id}`,
        )
        expect(dialog.get('.catalog-group-preview-notice').text()).toContain(
          fi.catalogGroups.previewNotice,
        )
        expect(dialog.find('.item-dialog-primary').exists()).toBe(false)
        expect(dialog.find('textarea[name="Info"]').exists()).toBe(false)
        expect(dialog.find('.catalog-group-edit-button').exists()).toBe(false)
        expect(
          dialog
            .get(`[${attribute}="${id}"] .catalog-group-preview-name`)
            .attributes('aria-pressed'),
        ).toBe('true')
        expect(dialog.get(`[data-related-id="${ownedId}"]`).attributes('aria-pressed')).toBe(
          'false',
        )
        await dialog.get('form').trigger('submit')
      }
      expect(request).toHaveBeenCalledTimes(1)
      expect(table.emitted('changed')).toBeUndefined()
      await dialog.get('.catalog-group-preview-notice button').trigger('click')
      expect(dialog.find('textarea[name="Info"]').exists()).toBe(false)
      expect(dialog.find('.catalog-group-edit-button').exists()).toBe(true)
      expect(dialog.find('.item-dialog-primary').exists()).toBe(false)
      await dialog.get(`[${attribute}="8"] .catalog-group-preview-name`).trigger('click')
      await dialog.get(`[data-related-id="${ownedId}"]`).trigger('click')
      expect(dialog.find('.catalog-group-preview-notice').exists()).toBe(false)
      expect(dialog.find('textarea[name="Info"]').exists()).toBe(false)
    },
  )

  it.each(['fi', 'en'])(
    'imports a missing franchise game and refreshes ownership in %s',
    async (locale) => {
      const games = [3, 8].map((id) => ({
        igdbId: id,
        title: `Game ${id}`,
        overview: `Summary ${id}`,
        releaseDate: '2020-01-01',
        coverImageId: `cover_${id}`,
        platforms: ['Nintendo Switch'],
        sourceUrl: `https://www.igdb.com/games/game-${id}`,
        groups: [gameGroup],
      }))
      const request = vi.fn(async (path: string, options?: RequestInit) => {
        if (path.includes('/igdb/franchises/99/games'))
          return new Response(JSON.stringify({ page: 1, hasNextPage: false, results: games }))
        if (path === '/api/igdb/import')
          return new Response(JSON.stringify({ id: 8, name: 'Game 8' }), { status: 201 })
        throw new Error(`Unexpected request ${path} ${options?.method}`)
      })
      vi.stubGlobal('fetch', request)
      const table = await setup(locale)
      await table.get('tr[data-item-id="3"] .catalog-group-open-button').trigger('click')
      await vi.waitFor(() => expect(document.querySelector('[data-game-id="8"]')).not.toBeNull())
      const dialog = new DOMWrapper(document.querySelector<HTMLElement>('.catalog-group-dialog')!)
      const labels = locale === 'fi' ? fi : en
      expect(dialog.get('[data-game-id="3"]').text()).toContain(labels.catalogGroups.owned)
      await dialog.get('[data-game-id="8"] .catalog-group-preview-name').trigger('click')
      expect(dialog.find('.catalog-group-preview-notice').exists()).toBe(true)
      await dialog.get('[data-game-id="8"] .positive-button').trigger('click')
      await vi.waitFor(() =>
        expect(document.querySelector('.catalog-dialog-selected')).not.toBeNull(),
      )
      const importer = new DOMWrapper(
        document.querySelector<HTMLElement>('.catalog-dialog-selected')!,
      )
      expect(importer.get('input[name="Name"]').element).toHaveProperty('value', 'Game 8')
      expect(
        importer
          .findAll('select[name="Platform"] option')
          .map((option) => option.attributes('value')),
      ).toEqual(['', '18', '99'])
      await importer.get('select[name="Platform"]').setValue('18')
      expect(importer.get('select[name="Store"]').text()).toContain('Nintendo eShop')
      await importer.get('select[name="Store"]').setValue('11')
      await importer.get('input[name="IsPhysical"]').setValue(true)
      expect(importer.get('select[name="Store"]').element).toHaveProperty('disabled', true)
      expect(importer.get('select[name="Store"]').element).toHaveProperty('value', '')
      await importer.get('textarea[name="Info"]').setValue('New physical copy')
      await importer.get('.tmdb-import-form').trigger('submit')
      await vi.waitFor(() => expect(table.emitted('changed')).toHaveLength(1))
      const imported = request.mock.calls.find(([path]) => path === '/api/igdb/import')!
      expect(JSON.parse(imported[1]!.body as string)).toMatchObject({
        igdbId: 8,
        item: {
          name: 'Game 8',
          mediaType: 3,
          platform: 18,
          isPhysical: true,
          info: 'New physical copy',
        },
      })
      expect(JSON.parse(imported[1]!.body as string).item.store).toBeUndefined()
      expect(dialog.find('textarea[name="Info"]').exists()).toBe(false)
      await table.setProps({
        items: [...items, { ...items[2]!, id: 8, igdbId: 8, name: 'Game 8' }],
      })
      expect(dialog.get('[data-game-id="8"]').text()).toContain(labels.catalogGroups.owned)
      await dialog.get('[data-game-id="8"] .catalog-group-preview-name').trigger('click')
      await vi.waitFor(() =>
        expect(dialog.get('.catalog-group-members [aria-pressed="true"]').text()).toBe('Game 8'),
      )
      expect(dialog.find('.catalog-group-edit-button').exists()).toBe(true)
    },
  )

  it.each(['fi', 'en'])(
    'adds missing TMDB series movies and refreshes ownership in %s',
    async (locale) => {
      const movies = [1, 2, 8].map((id) => ({
        tmdbId: id,
        mediaType: 1,
        title: `Movie ${id}`,
        originalTitle: `Movie ${id}`,
        language: locale === 'fi' ? 'fi-FI' : 'en-US',
        overview: `Overview ${id}`,
        releaseDate: '2024-01-01',
        posterPath: `/cover-${id}.jpg`,
        groups: [movieGroup],
      }))
      const request = vi.fn(async (path: string, options?: RequestInit) => {
        if (path.includes('/collections/99/movies')) return new Response(JSON.stringify(movies))
        if (path.includes('/tmdb/details')) return new Response(JSON.stringify(movies[2]))
        if (path === '/api/tmdb/import')
          return new Response(JSON.stringify({ id: 8, name: 'Movie 8' }), { status: 201 })
        throw new Error(`Unexpected request ${path} ${options?.method}`)
      })
      vi.stubGlobal('fetch', request)
      const table = await setup(locale)
      await table.get('tr[data-item-id="1"] .catalog-group-open-button').trigger('click')
      await vi.waitFor(() => expect(document.querySelector('[data-movie-id="8"]')).not.toBeNull())
      const dialog = new DOMWrapper(document.querySelector<HTMLElement>('.catalog-group-dialog')!)
      const messages = locale === 'fi' ? fi : en
      expect(dialog.get('[data-movie-id="1"]').text()).toContain(messages.catalogGroups.owned)
      await dialog.get('[data-movie-id="2"] .catalog-group-preview-name').trigger('click')
      await vi.waitFor(() =>
        expect(dialog.get('.catalog-group-members [aria-pressed="true"]').text()).toBe(
          'Dune Part Two',
        ),
      )
      await dialog.get('[data-movie-id="8"] .catalog-group-preview-name').trigger('click')
      expect(dialog.find('.catalog-group-preview-notice').exists()).toBe(true)
      await dialog.get('[data-movie-id="8"] .positive-button').trigger('click')
      await vi.waitFor(() =>
        expect(document.querySelector('.catalog-dialog-selected')).not.toBeNull(),
      )
      const importer = new DOMWrapper(
        document.querySelector<HTMLElement>('.catalog-dialog-selected')!,
      )
      expect(importer.get('input[name="Name"]').element).toHaveProperty('value', 'Movie 8')
      await vi.waitFor(() =>
        expect(importer.get('fieldset').element).toHaveProperty('disabled', false),
      )
      await importer.get('.item-dialog-cancel').trigger('click')
      await vi.waitFor(() =>
        expect((importer.element.closest('.item-dialog-layer') as HTMLElement).style.display).toBe(
          'none',
        ),
      )
      expect(table.emitted('changed')).toBeUndefined()
      expect(dialog.find('textarea[name="Info"]').exists()).toBe(false)
      await dialog.get('[data-movie-id="8"] .positive-button').trigger('click')
      await vi.waitFor(() =>
        expect(importer.get('fieldset').element).toHaveProperty('disabled', false),
      )
      await importer.get('select[name="MediaFormat"]').setValue('3')
      await importer.get('textarea[name="Info"]').setValue('My new copy')
      await vi.waitFor(() =>
        expect(importer.get('fieldset').element).toHaveProperty('disabled', false),
      )
      await importer.get('.tmdb-import-form').trigger('submit')
      await vi.waitFor(() => expect(table.emitted('changed')).toHaveLength(1))
      const imported = request.mock.calls.find(([path]) => path === '/api/tmdb/import')!
      expect(JSON.parse(imported[1]!.body as string)).toMatchObject({
        tmdbId: 8,
        item: { name: 'Movie 8', mediaType: 1, mediaFormat: 3, info: 'My new copy' },
      })
      expect(dialog.find('textarea[name="Info"]').exists()).toBe(false)
      await table.setProps({
        items: [...items, { ...items[0]!, id: 8, name: 'Movie 8', tmdbId: 8 }],
      })
      expect(dialog.get('[data-movie-id="8"]').text()).toContain(messages.catalogGroups.owned)
      expect(dialog.find('[data-movie-id="8"] .positive-button').exists()).toBe(false)
    },
  )

  it('filters custom TV franchises and opens their series without mixing provider group IDs', async () => {
    const table = await setup()
    const tvFranchise = { source: 'TV' as const, id: 99, name: 'Stargate' }
    const series: CollectionItem[] = [
      {
        id: 10,
        name: 'Stargate SG-1',
        mediaType: 2,
        mediaFormat: 2,
        info: null,
        tvFranchise,
        tmdbId: 4629,
        posterPath: '/first.jpg',
        sourceMetadata: { ...metadata('Stargate SG-1', 'TMDB'), groups: [] },
      },
      {
        id: 11,
        name: 'Stargate Atlantis',
        mediaType: 2,
        mediaFormat: 2,
        info: null,
        tvFranchise,
        tmdbId: 2290,
        posterPath: '/second.jpg',
        sourceMetadata: { ...metadata('Stargate Atlantis', 'TMDB'), groups: [] },
      },
    ]
    await table.setProps({ items: [...items, ...series] })
    await table.get('.collection-filters-toggle').trigger('click')
    await table.get('select[name="FilterGroup"]').setValue('TV:99')
    expect(
      table
        .findAll('tbody tr[data-item-id]:not([aria-hidden="true"])')
        .map((row) => row.attributes('data-item-id')),
    ).toEqual(['10', '11'])
    await table.get('tr[data-item-id="10"] .catalog-group-open-button').trigger('click')
    await vi.waitFor(() => expect(document.querySelector('.catalog-group-dialog')).not.toBeNull())
    const dialog = new DOMWrapper(document.querySelector<HTMLElement>('.catalog-group-dialog')!)
    expect(dialog.findAll('.catalog-group-member-name').map((button) => button.text())).toEqual([
      'Stargate SG-1',
      'Stargate Atlantis',
    ])
    await dialog.get('[data-related-id="11"]').trigger('click')
    await vi.waitFor(() =>
      expect(dialog.get('.catalog-group-members [aria-pressed="true"]').text()).toBe(
        'Stargate Atlantis',
      ),
    )
    expect(dialog.find('select[name="TvFranchise"]').exists()).toBe(false)
    expect(dialog.find('.catalog-group-edit-button').exists()).toBe(true)
    await dialog.get('.catalog-group-edit-button').trigger('click')
    await vi.waitFor(() =>
      expect(document.querySelector('.item-dialog-edit:not(.catalog-group-dialog)')).not.toBeNull(),
    )
    const editor = new DOMWrapper(
      document.querySelector<HTMLElement>('.item-dialog-edit:not(.catalog-group-dialog)')!,
    )
    expect(editor.get('input[name="Name"]').element).toHaveProperty('value', 'Stargate Atlantis')
    expect(editor.get('input[name="TvFranchise"]').element).toHaveProperty('value', 'Stargate')
  })
  it.each(['TMDB', 'IGDB'] as const)(
    'animates the shared %s editor height when switching titles',
    async (source) => {
      const table = await setup()
      if (source === 'IGDB')
        await table.setProps({
          items: [
            ...items,
            {
              ...items[2]!,
              id: 5,
              name: 'Another game',
              sourceMetadata: metadata('Another game', 'IGDB'),
            },
          ],
        })
      const first = source === 'TMDB' ? 1 : 3
      const second = source === 'TMDB' ? 2 : 5
      await table.get(`tr[data-item-id="${first}"] .catalog-group-open-button`).trigger('click')
      await vi.waitFor(() => expect(document.querySelector('.catalog-group-dialog')).not.toBeNull())
      const dialog = new DOMWrapper(document.querySelector<HTMLElement>('.catalog-group-dialog')!)
      let height = 300
      const measure = vi.fn(() => height)
      Object.defineProperty(dialog.element, 'offsetHeight', { get: measure })
      const animate = vi.fn(() => ({ cancel: vi.fn(), onfinish: null }))
      Object.defineProperty(dialog.element, 'animate', { value: animate })
      dialog.element.classList.add('height-measurement-ready')
      await vi.waitFor(() => expect(measure).toHaveBeenCalled())
      height = 500
      await dialog.get(`[data-related-id="${second}"]`).trigger('click')
      await vi.waitFor(() =>
        expect(animate).toHaveBeenCalledWith(
          [{ height: '300px' }, { height: '500px' }],
          expect.objectContaining({ duration: 250 }),
        ),
      )
      expect(dialog.get('.catalog-group-members [aria-pressed="true"]').text()).toBe(
        source === 'TMDB' ? 'Dune Part Two' : 'Another game',
      )
    },
  )

  it('includes distinct memberships from movie box contents', () => {
    expect(
      itemCatalogGroups({
        ...items[0]!,
        isCollection: true,
        collectionContents: [
          { name: 'Part one', sourceMetadata: metadata('Dune', 'TMDB') },
          { name: 'Part two', sourceMetadata: metadata('Dune Part Two', 'TMDB') },
          {
            name: 'Another',
            sourceMetadata: {
              ...metadata('Other', 'TMDB'),
              groups: [{ source: 'TMDB', id: 100, name: 'Other series' }],
            },
          },
        ],
      }),
    ).toEqual([movieGroup, { source: 'TMDB', id: 100, name: 'Other series' }])
  })

  it.each(['fi', 'en'])(
    'combines group, format and name filters with distinct provider IDs in %s',
    async (locale) => {
      const table = await setup(locale)
      expect(table.findAll('.catalog-group-badge').map((badge) => badge.text())).toEqual([
        'Dune Collection',
        'Dune Collection',
        'Dune Universe',
      ])
      expect(table.get('tr[data-item-id="4"]').find('.catalog-group-badge').exists()).toBe(false)
      await table.get('.collection-filters-toggle').trigger('click')
      await table.get('select[name="FilterGroup"]').setValue('TMDB:99')
      const visibleIds = () =>
        table
          .findAll('tbody tr[data-item-id]:not([aria-hidden="true"])')
          .map((row) => row.attributes('data-item-id'))
      expect(visibleIds()).toEqual(['1', '2'])
      await table.get('input[type="search"]').setValue('Part Two')
      expect(visibleIds()).toEqual(['2'])
      await table.get('input[type="search"]').setValue('')
      await table.get('select[name="FilterGroup"]').setValue('IGDB:99')
      expect(visibleIds()).toEqual(['3'])
      await table.setProps({ category: 'movies' })
      await table.get('select[name="FilterGroup"]').setValue('TMDB:99')
      await table.get('select[name="FilterFormat"]').setValue('2')
      await vi.waitFor(() => expect(visibleIds()).toEqual(['1']))
    },
  )

  it('opens all owned group members from a filtered row, switches cover/details and saves the selected item', async () => {
    const request = vi.fn().mockResolvedValue(new Response('{"id":1}'))
    vi.stubGlobal('fetch', request)
    const table = await setup()
    await table.get('input[type="search"]').setValue('Part Two')
    await table.get('tr[data-item-id="2"] .catalog-group-open-button').trigger('click')
    await vi.waitFor(() => expect(document.querySelector('.catalog-group-dialog')).not.toBeNull())
    const dialog = new DOMWrapper(document.querySelector<HTMLElement>('.catalog-group-dialog')!)
    expect(dialog.findAll('.catalog-group-member-name').map((button) => button.text())).toEqual([
      'Dune',
      'Dune Part Two',
    ])
    expect(dialog.get('.catalog-group-members [aria-pressed="true"]').text()).toBe('Dune Part Two')
    expect(dialog.text()).toContain('Description of Dune Part Two')
    expect(dialog.get('.item-dialog-poster').attributes('src')).toContain('/second.jpg')
    await dialog.get('[data-related-id="1"]').trigger('click')
    await vi.waitFor(() =>
      expect(dialog.get('.catalog-group-members [aria-pressed="true"]').text()).toBe('Dune'),
    )
    await vi.waitFor(() => expect(dialog.text()).toContain('Description of Dune'))
    await vi.waitFor(() => expect(dialog.find('img[src$="/first.jpg"]').exists()).toBe(true))
    expect(dialog.find('input[name="Name"]').exists()).toBe(false)
    expect(dialog.find('.item-dialog-primary').exists()).toBe(false)
    expect(dialog.get('.catalog-group-edit-button').text()).toBe(fi.catalogGroups.edit)
    await dialog.get('.catalog-group-edit-button').trigger('click')
    await vi.waitFor(() =>
      expect(document.querySelector('.item-dialog-edit:not(.catalog-group-dialog)')).not.toBeNull(),
    )
    const editor = new DOMWrapper(
      document.querySelector<HTMLElement>('.item-dialog-edit:not(.catalog-group-dialog)')!,
    )
    expect(editor.get('input[name="Name"]').element).toHaveProperty('value', 'Dune')
    await editor.get('textarea[name="Info"]').setValue('Edited in series view')
    await editor.get('form').trigger('submit')
    await vi.waitFor(() => expect(table.emitted('changed')).toHaveLength(1))
    const update = request.mock.calls.find((call) => call[1]?.method === 'PUT')!
    expect(update[0]).toBe('/api/collection/1')
    expect(JSON.parse(update[1].body).Info).toBe('Edited in series view')
    expect((dialog.element.closest('.item-dialog-layer') as HTMLElement).style.display).not.toBe(
      'none',
    )
    await table.setProps({
      items: items.map((item) =>
        item.id === 1 ? { ...item, name: 'Updated Dune', isNameCustom: true } : item,
      ),
    })
    expect(dialog.get('.catalog-group-members [aria-pressed="true"]').text()).toBe('Updated Dune')
  })

  it.each(['fi', 'en'])(
    'cancels the separate editor and returns to the franchise browser in %s',
    async (locale) => {
      const table = await setup(locale)
      await table.get('tr[data-item-id="3"] .catalog-group-open-button').trigger('click')
      await vi.waitFor(() => expect(document.querySelector('.catalog-group-dialog')).not.toBeNull())
      const dialog = new DOMWrapper(document.querySelector<HTMLElement>('.catalog-group-dialog')!)
      expect(dialog.get('.catalog-group-edit-button').text()).toBe(
        (locale === 'fi' ? fi : en).catalogGroups.edit,
      )
      expect(dialog.find('input[name="Name"]').exists()).toBe(false)
      await dialog.get('.catalog-group-edit-button').trigger('click')
      await vi.waitFor(() =>
        expect(
          document.querySelector('.item-dialog-edit:not(.catalog-group-dialog)'),
        ).not.toBeNull(),
      )
      const editor = new DOMWrapper(
        document.querySelector<HTMLElement>('.item-dialog-edit:not(.catalog-group-dialog)')!,
      )
      expect(editor.get('input[name="Name"]').element).toHaveProperty('value', 'Dune game')
      await editor.get('input[name="Name"]').setValue('Unsaved title')
      await editor.get('.item-dialog-cancel').trigger('click')
      await vi.waitFor(() =>
        expect((editor.element.closest('.item-dialog-layer') as HTMLElement).style.display).toBe(
          'none',
        ),
      )
      expect(table.emitted('changed')).toBeUndefined()
      expect(dialog.get('.catalog-group-members [aria-pressed="true"]').text()).toBe('Dune game')
      expect((dialog.element.closest('.item-dialog-layer') as HTMLElement).style.display).not.toBe(
        'none',
      )
      await vi.waitFor(() =>
        expect(document.activeElement).toBe(dialog.get('.catalog-group-edit-button').element),
      )
    },
  )
})
