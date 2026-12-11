import { afterEach, expect, it, vi } from 'vitest'
import { DOMWrapper, mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import CollectionTable from '../CollectionTable.vue'
import MusicDetails from '../MusicDetails.vue'
import {
  emptyMusic,
  musicArtistTerms,
  musicMatchesArtist,
  trackArtistNames,
  type MusicArtist,
} from '../../models/music'
import { displayItemName, searchableItemNames } from '../../models/itemNames'
import type { CollectionItem } from '../../models/collection'
import fi from '../../lang/fi.json'
import en from '../../lang/en.json'
import { useTagSettings } from '../../composables/useTagSettings'

let wrapper: VueWrapper | undefined
const alpha: MusicArtist = {
  discogsId: 11,
  name: 'Alpha Artist',
  nameVariation: 'Alpha',
  join: '&',
}
const beta: MusicArtist = { discogsId: 22, name: 'Beta Artist', nameVariation: 'Beta' }
const guest: MusicArtist = { discogsId: 33, name: 'Guest Artist', nameVariation: 'Guest' }
const release = {
  ...emptyMusic(),
  discogsId: 105,
  title: 'Collaboration',
  artist: 'Alpha & Beta',
  artists: [alpha, beta],
  tracklist: [{ position: '1', title: 'Song', duration: '3:00', artists: [alpha, guest] }],
}
const compilation = {
  ...release,
  discogsId: 106,
  title: 'Compilation',
  artist: 'Various',
  artists: [{ discogsId: 194, name: 'Various' }],
  tracklist: [
    { position: '1', title: 'Song A', duration: '', artists: [alpha, guest] },
    { position: '2', title: 'Song B', duration: '', artists: [beta] },
  ],
}
const items: CollectionItem[] = [
  { id: 1, name: 'Collaboration', mediaType: 5, mediaFormat: 7, info: null, music: release },
  { id: 2, name: 'Compilation', mediaType: 5, mediaFormat: 7, info: null, music: compilation },
  {
    id: 3,
    name: 'Solo',
    mediaType: 5,
    mediaFormat: 8,
    info: null,
    music: {
      ...release,
      discogsId: 107,
      artist: 'Alpha Artist',
      artists: [{ ...alpha, nameVariation: '' }],
      tracklist: [],
    },
  },
  {
    id: 4,
    name: 'Other',
    mediaType: 5,
    mediaFormat: 7,
    info: null,
    music: {
      ...release,
      discogsId: 108,
      artist: 'Different',
      artists: [{ discogsId: 44, name: 'Different' }],
      tracklist: [],
    },
  },
]
afterEach(() => {
  useTagSettings().artistLimit.value = 'release'
  wrapper?.unmount()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

it('retains individual names and variations, deduplicates credits and keeps track artists separate from VA', () => {
  const terms = musicArtistTerms(release)
  expect(terms.map((artist) => [artist.value, artist.trackOnly])).toEqual([
    ['discogs:11', false],
    ['discogs:22', false],
    ['discogs:33', true],
  ])
  expect(terms[0]!.names).toContain('Alpha Artist')
  expect(terms[0]!.names).toContain('Alpha')
  expect(musicMatchesArtist(compilation, 'discogs:33')).toBe(true)
  expect(musicMatchesArtist(compilation, 'discogs:194')).toBe(true)
  expect(displayItemName(items[1]!, 'en')).toBe('VA - Compilation')
  expect(searchableItemNames(items[1]!)).toContain('Guest Artist')
  expect(trackArtistNames(compilation.tracklist[0]!)).toBe('Alpha, Guest')
})

it.each(['fi', 'en'])(
  'shows release/track artist tags, filters by stable ID and searches canonical names in %s',
  async (locale) => {
    useTagSettings().artistLimit.value = 'all'
    vi.stubGlobal('scrollTo', vi.fn())
    wrapper = mount(CollectionTable, {
      props: { items, category: 'music', loading: false, error: false },
      attachTo: document.body,
      global: {
        plugins: [createI18n({ legacy: false, locale, messages: { fi, en } })],
        stubs: { transition: false, 'transition-group': false },
      },
    })
    const row = () => wrapper!.get('tr[data-item-id="1"]')
    const ids = () =>
      wrapper!
        .findAll('tbody tr[data-item-id]:not([aria-hidden="true"])')
        .map((row) => Number(row.attributes('data-item-id')))
    expect(
      row()
        .findAll('.music-artist-badge')
        .map((tag) => tag.text()),
    ).toEqual(['Alpha', 'Beta', 'Guest'])
    expect(wrapper.get('tr[data-item-id="2"] .music-artist-badge').text()).toBe('VA')
    const guestTag = row().get('[data-artist="discogs:33"]')
    expect(guestTag.attributes('data-artist-scope')).toBe('track')
    await new DOMWrapper(guestTag.element.closest('.toolbar-tooltip')!).trigger('mouseenter')
    expect(new DOMWrapper(document.body).get('[role="tooltip"]').text()).toBe(
      (locale === 'fi' ? fi : en).music.showTrackArtist.replace('{name}', 'Guest'),
    )
    await guestTag.trigger('click')
    await vi.waitFor(() => expect(ids()).toEqual([1, 2]))
    expect(row().get('[data-artist="discogs:33"]').attributes('aria-pressed')).toBe('true')
    await row().get('[data-artist="discogs:33"]').trigger('click')
    await vi.waitFor(() => expect(ids()).toEqual([1, 2, 3, 4]))
    await row().get('[data-artist="discogs:11"]').trigger('click')
    await vi.waitFor(() => expect(ids()).toEqual([1, 2, 3]))
    await wrapper.get('.collection-filters-toggle').trigger('click')
    expect(wrapper.get('select[name="FilterArtist"]').element).toHaveProperty('value', 'discogs:11')
    await wrapper.get('select[name="FilterFormat"]').setValue('8')
    await vi.waitFor(() => expect(ids()).toEqual([3]))
    await wrapper.get('.collection-filters-clear').trigger('click')
    await wrapper.get('input[type="search"]').setValue('Guest Artist')
    await vi.waitFor(() => expect(ids()).toEqual([1, 2]))
  },
)

it('counts track artists in a numeric tag limit and lists remaining compilation artists in the tooltip', async () => {
  useTagSettings().artistLimit.value = 3
  vi.stubGlobal('scrollTo', vi.fn())
  wrapper = mount(CollectionTable, {
    props: { items, category: 'music', loading: false, error: false },
    global: {
      plugins: [createI18n({ legacy: false, locale: 'fi', messages: { fi, en } })],
      stubs: { transition: true, 'transition-group': false },
    },
  })
  const row = () => wrapper!.get('tr[data-item-id="2"]')
  expect(
    row()
      .findAll('.music-artist-badge')
      .map((tag) => tag.text()),
  ).toEqual(['VA', 'Alpha', 'Guest'])
  expect(row().get('.hidden-tag-summary').text()).toBe('+1')
  await row().get('.hidden-tag-tooltip').trigger('mouseenter')
  const tooltip = new DOMWrapper(document.body).get('[role="tooltip"]')
  expect(tooltip.get('strong').text()).toBe('Piilotetut artistit:')
  expect(tooltip.text()).toContain('Beta')
  expect(tooltip.text()).not.toContain('Alpha')
  expect(tooltip.findAll('br')).toHaveLength(0)
  await row().get('.hidden-tag-tooltip').trigger('mouseleave')
  await row().get('[data-artist="discogs:33"]').trigger('click')
  expect(
    wrapper
      .findAll('tbody tr[data-item-id]:not([aria-hidden="true"])')
      .map((entry) => entry.attributes('data-item-id')),
  ).toEqual(['1', '2'])
})

it('shows VA at release level and individual performers in the tracklist', () => {
  wrapper = mount(MusicDetails, {
    props: { music: compilation },
    global: { plugins: [createI18n({ legacy: false, locale: 'fi', messages: { fi, en } })] },
  })
  expect(wrapper.get('.music-credit-list').text()).toBe('VA')
  expect(wrapper.get('.music-tracklist').text()).toContain('Alpha, Guest')
  expect(wrapper.get('.music-tracklist').text()).toContain('Beta')
})
