import { afterEach, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import CollectionTable from '../CollectionTable.vue'
import type { CollectionCategory, CollectionItem } from '../../models/collection'
import fi from '../../lang/fi.json'
import en from '../../lang/en.json'

let wrapper: VueWrapper | undefined
async function setup(items: CollectionItem[], category: CollectionCategory, locale = 'fi') {
  vi.stubGlobal('scrollTo', vi.fn())
  wrapper = mount(CollectionTable, {
    props: { items, category, loading: false, error: false },
    global: {
      plugins: [createI18n({ legacy: false, locale, messages: { fi, en } })],
      stubs: {
        transition: true,
        'transition-group': false,
        CollectionItemDialog: true,
        CollectionInfoDialog: true,
        DeleteCollectionItemDialog: true,
        TmdbImportDialog: true,
        IgdbImportDialog: true,
        BggImportDialog: true,
      },
    },
  })
  await wrapper.get('.collection-filters-toggle').trigger('click')
  return wrapper
}
const ids = () =>
  wrapper!
    .findAll('tbody tr[data-item-id]:not([aria-hidden="true"])')
    .map((row) => Number(row.attributes('data-item-id')))
afterEach(() => {
  wrapper?.unmount()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

it.each(['fi', 'en'])(
  'toggles movie format, box and franchise tags, retaining search and showing selection tooltips in %s',
  async (locale) => {
    const group = { source: 'TMDB' as const, id: 9, name: 'Movie series' }
    const view = await setup(
      [
        {
          id: 1,
          name: 'Movie one',
          mediaType: 1,
          mediaFormat: 2,
          info: null,
          manualGroups: [group],
        },
        {
          id: 2,
          name: 'Movie box',
          mediaType: 1,
          mediaFormat: 1,
          info: null,
          isCollection: true,
          manualGroups: [group],
        },
        { id: 3, name: 'Movie other', mediaType: 1, mediaFormat: 3, info: null },
      ],
      'movies',
      locale,
    )
    await view.get('input[type="search"]').setValue('Movie')
    await view.get('tr[data-item-id="1"] .media-format-badge').trigger('click')
    expect(ids()).toEqual([1])
    expect(view.get('tr[data-item-id="1"] .media-format-badge').attributes('aria-pressed')).toBe(
      'true',
    )
    expect((view.get('select[name="FilterFormat"]').element as HTMLSelectElement).value).toBe('2')
    const tooltip = view.get('.media-format-badges .toolbar-tooltip')
    await tooltip.trigger('mouseenter')
    expect(document.body.querySelector('[role="tooltip"]')?.textContent).toBe(
      locale === 'fi' ? 'Poista tunnisteen Blu-ray suodatus' : 'Remove filter for Blu-ray',
    )
    await tooltip.trigger('mouseleave')
    await view.get('.media-format-badge').trigger('click')
    expect(ids()).toEqual([1, 2, 3])
    await view.get('tr[data-item-id="1"] .catalog-group-badge').trigger('click')
    expect(ids()).toEqual([1, 2])
    expect(view.get('.catalog-group-badge').attributes('aria-pressed')).toBe('true')
    expect((view.get('select[name="FilterGroup"]').element as HTMLSelectElement).value).toBe(
      'TMDB:9',
    )
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    await view.get('tr[data-item-id="1"] .catalog-group-badge').trigger('click')
    expect(ids()).toEqual([1, 2, 3])
    await view.get('tr[data-item-id="2"] .media-format-badge').trigger('click')
    expect(ids()).toEqual([2])
    await view.get('tr[data-item-id="2"] .media-format-badge').trigger('click')
    expect(ids()).toEqual([1, 2, 3])
    expect((view.get('input[type="search"]').element as HTMLInputElement).value).toBe('Movie')
    await view.get('select[name="FilterFormat"]').setValue('3')
    expect(view.get('tr[data-item-id="3"] .media-format-badge').attributes('aria-pressed')).toBe(
      'true',
    )
  },
)

it('toggles complete-series and individual-season tags for mixed ownership', async () => {
  const view = await setup(
    [
      { id: 10, name: 'Complete', mediaType: 2, mediaFormat: 2, isCompleteBox: true, info: null },
      {
        id: 11,
        name: 'Seasons',
        mediaType: 2,
        mediaFormat: 1,
        ownedSeasons: [{ seasonNumber: 1, mediaFormat: 1 }],
        info: null,
      },
      {
        id: 12,
        name: 'Mixed',
        mediaType: 2,
        mediaFormat: 2,
        info: null,
        versions: [
          { id: 0, mediaFormat: 2, isCompleteBox: true, info: null },
          {
            id: 4,
            mediaFormat: 1,
            ownedSeasons: [{ seasonNumber: 1, mediaFormat: 1 }],
            info: null,
          },
        ],
      },
    ],
    'tvSeries',
  )
  await view.get('tr[data-item-id="10"] .media-complete-box-badge').trigger('click')
  expect(ids()).toEqual([10, 12])
  expect(view.get('.media-complete-box-badge').attributes('aria-pressed')).toBe('true')
  await view.get('tr[data-item-id="12"] .media-individual-seasons-badge').trigger('click')
  expect(ids()).toEqual([11, 12])
  expect(view.get('.media-individual-seasons-badge').attributes('aria-pressed')).toBe('true')
  await view.get('tr[data-item-id="11"] .media-individual-seasons-badge').trigger('click')
  expect(ids()).toEqual([10, 11, 12])
})

it('filters platform and store against the same owned version and toggles only the tag fields', async () => {
  const view = await setup(
    [
      {
        id: 20,
        name: 'Multiplatform',
        mediaType: 3,
        mediaFormat: null,
        info: null,
        versions: [
          { id: 0, mediaFormat: null, platform: 4, store: 9, isPhysical: false, info: null },
          { id: 3, mediaFormat: null, platform: 9, store: 10, isPhysical: false, info: null },
        ],
      },
      {
        id: 21,
        name: 'Physical',
        mediaType: 3,
        mediaFormat: null,
        platform: 4,
        isPhysical: true,
        info: null,
      },
      {
        id: 22,
        name: 'Xbox',
        mediaType: 3,
        mediaFormat: null,
        platform: 4,
        store: 9,
        isPhysical: false,
        info: null,
      },
      {
        id: 23,
        name: 'PC',
        mediaType: 3,
        mediaFormat: null,
        platform: 26,
        store: 1,
        isPhysical: false,
        info: null,
      },
    ],
    'videoGames',
  )
  await view.get('tr[data-item-id="20"] .game-platform-badge').trigger('click')
  expect(ids()).toEqual([20, 22])
  expect(view.get('.game-platform-badge').attributes('aria-pressed')).toBe('true')
  expect((view.get('select[name="FilterStore"]').element as HTMLSelectElement).value).toBe('9')
  await view.get('tr[data-item-id="20"] .game-platform-badge').trigger('click')
  expect(ids()).toEqual([20, 21, 22, 23])
  await view.get('select[name="FilterCopyType"]').setValue('digital')
  await view.get('tr[data-item-id="20"]').findAll('.game-platform-badge')[1]!.trigger('click')
  expect(ids()).toEqual([20])
  await view.get('tr[data-item-id="20"]').findAll('.game-platform-badge')[1]!.trigger('click')
  expect(ids()).toEqual([20, 22, 23])
  expect((view.get('select[name="FilterCopyType"]').element as HTMLSelectElement).value).toBe(
    'digital',
  )
})

it.each(['fi', 'en'])(
  'filters distinct copy-type tags across versions and preserves platform/search filters in %s',
  async (locale) => {
    const view = await setup(
      [
        {
          id: 1,
          name: 'Game both',
          mediaType: 3,
          mediaFormat: null,
          info: null,
          versions: [
            { id: 0, platform: 4, mediaFormat: null, isPhysical: true, info: null },
            { id: 2, platform: 9, mediaFormat: null, isPhysical: false, info: null },
            { id: 3, platform: 4, mediaFormat: null, isPhysical: true, info: null },
          ],
        },
        {
          id: 2,
          name: 'Game digital',
          mediaType: 3,
          platform: 4,
          mediaFormat: null,
          isPhysical: false,
          info: null,
        },
        { id: 3, name: 'Game legacy', mediaType: 3, platform: 4, mediaFormat: null, info: null },
      ],
      'videoGames',
      locale,
    )
    const tags = view.get('tr[data-item-id="1"]').findAll('.game-copy-type-badge')
    expect(tags.map((tag) => tag.text())).toEqual(
      locale === 'fi' ? ['Fyysinen', 'Digitaalinen'] : ['Physical', 'Digital'],
    )
    const tooltips = view.get('tr[data-item-id="1"]').findAll('.game-copy-type-tooltip')
    for (const [index, expected] of (locale === 'fi'
      ? ['Näytä fyysiset kopiot', 'Näytä digitaaliset kopiot']
      : ['Show physical copies', 'Show digital copies']
    ).entries()) {
      await tooltips[index]!.trigger('mouseenter')
      expect(document.body.querySelector('[role="tooltip"]')?.textContent).toBe(expected)
      await tooltips[index]!.trigger('mouseleave')
    }
    expect(view.find('.collection-copy-type').exists()).toBe(false)
    expect(view.findAll('thead th')).toHaveLength(3)
    await view.get('input[type="search"]').setValue('Game')
    await view.get('select[name="FilterPlatform"]').setValue('4')
    await view.get('tr[data-item-id="1"] [data-copy-type="digital"]').trigger('click')
    expect(ids()).toEqual([2])
    expect(view.get('tr[data-item-id="2"] .game-copy-type-badge').attributes('aria-pressed')).toBe(
      'true',
    )
    expect((view.get('select[name="FilterCopyType"]').element as HTMLSelectElement).value).toBe(
      'digital',
    )
    await view.get('tr[data-item-id="2"] .game-copy-type-tooltip').trigger('mouseenter')
    expect(document.body.querySelector('[role="tooltip"]')?.textContent).toBe(
      locale === 'fi' ? 'Poista kopiotyyppisuodatus' : 'Remove copy type filter',
    )
    await view.get('tr[data-item-id="2"] .game-copy-type-tooltip').trigger('mouseleave')
    await view.get('tr[data-item-id="2"] [data-copy-type="digital"]').trigger('click')
    expect(ids()).toEqual([1, 2, 3])
    expect((view.get('select[name="FilterPlatform"]').element as HTMLSelectElement).value).toBe('4')
    expect((view.get('input[type="search"]').element as HTMLInputElement).value).toBe('Game')
    await view.get('tr[data-item-id="3"] [data-copy-type="unknown"]').trigger('click')
    expect(ids()).toEqual([3])
    await view.get('tr[data-item-id="3"] .game-copy-type-badge').trigger('click')
    await view.get('tr[data-item-id="1"] [data-copy-type="physical"]').trigger('click')
    expect(ids()).toEqual([1])
    expect(view.get('[data-copy-type="physical"]').attributes('aria-pressed')).toBe('true')
  },
)

it('toggles board/card type, base/expansion/other and related-base-game tags with a visible resettable filter', async () => {
  const view = await setup(
    [
      {
        id: 30,
        name: 'Expansion',
        mediaType: 4,
        mediaFormat: 4,
        boardGameKind: 2,
        baseGames: [{ bggId: 100, name: 'Base' }],
        info: null,
      },
      {
        id: 31,
        name: 'Accessory',
        mediaType: 4,
        mediaFormat: 5,
        boardGameKind: 99,
        baseGames: [{ bggId: 100, name: 'Base' }],
        info: null,
      },
      {
        id: 32,
        name: 'Other expansion',
        mediaType: 4,
        mediaFormat: 4,
        boardGameKind: 2,
        baseGames: [{ name: 'Different base' }],
        info: null,
      },
      { id: 33, name: 'Base game', mediaType: 4, mediaFormat: 4, boardGameKind: 1, info: null },
    ],
    'boardGames',
  )
  await view.get('tr[data-item-id="30"] .bgg-required-game-badge').trigger('click')
  expect(ids()).toEqual([30, 31])
  expect(view.get('.bgg-required-game-badge').attributes('aria-pressed')).toBe('true')
  expect((view.get('select[name="FilterBaseGame"]').element as HTMLSelectElement).value).toBe(
    'bgg:100',
  )
  await view.get('.bgg-required-game-badge').trigger('click')
  expect(ids()).toEqual([30, 31, 32, 33])
  await view.get('tr[data-item-id="30"] .bgg-expansion-badge').trigger('click')
  expect(ids()).toEqual([30, 32])
  await view.get('tr[data-item-id="30"] .bgg-format-badge').trigger('click')
  await view.get('tr[data-item-id="30"] .bgg-expansion-badge').trigger('click')
  expect(ids()).toEqual([30, 32, 33])
  await view.get('.collection-filters-clear').trigger('click')
  await view.get('tr[data-item-id="31"] .bgg-other-game-badge').trigger('click')
  expect(ids()).toEqual([31])
  await view.get('.bgg-other-game-badge').trigger('click')
  await view.get('tr[data-item-id="33"] .bgg-base-game-badge').trigger('click')
  expect(ids()).toEqual([33])
})
