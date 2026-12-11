import { afterEach, expect, it, vi } from 'vitest'
import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import AppSettingsDialog from '../AppSettingsDialog.vue'
import CollectionTable from '../CollectionTable.vue'
import HiddenTagSummary from '../HiddenTagSummary.vue'
import {
  loadTagSettings,
  useTagSettings,
  visibleArtistTags,
  visibleGenres,
} from '../../composables/useTagSettings'
import { emptyBook } from '../../models/books'
import { emptyMusic } from '../../models/music'
import type { CollectionItem } from '../../models/collection'
import fi from '../../lang/fi.json'
import en from '../../lang/en.json'

let wrapper: VueWrapper | undefined
const settings = useTagSettings()
afterEach(() => {
  wrapper?.unmount()
  settings.genreLimit.value = 3
  settings.artistLimit.value = 'release'
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})
const music = {
  ...emptyMusic(),
  artists: [{ name: 'First' }, { name: 'Second' }],
  tracklist: [{ position: '1', title: 'Song', duration: '', artists: [{ name: 'Guest' }] }],
}
const genres = ['Fiction', 'Science Fiction', 'Space Opera', 'Adventure']

it('defaults to three genres and all release artists, supports zero and retains preferences', () => {
  const saved = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
  })
  loadTagSettings()
  expect(visibleGenres(genres)).toEqual(genres.slice(0, 3))
  expect(visibleArtistTags(music).map((artist) => artist.label)).toEqual(['First', 'Second'])
  settings.genreLimit.value = 0
  settings.artistLimit.value = 0
  expect(visibleGenres(genres)).toEqual([])
  expect(visibleArtistTags(music)).toEqual([])
  expect(saved.get('mmc-genre-tag-limit')).toBe('0')
  expect(saved.get('mmc-artist-tag-limit')).toBe('0')
  loadTagSettings()
  expect(settings.genreLimit.value).toBe(0)
  expect(settings.artistLimit.value).toBe(0)
  settings.genreLimit.value = 'all'
  settings.artistLimit.value = 'all'
  loadTagSettings()
  expect(visibleGenres(genres)).toEqual(genres)
  expect(visibleArtistTags(music)).toHaveLength(3)
  for (const invalid of ['-1', '1.5', '', 'invalid']) {
    saved.set('mmc-genre-tag-limit', invalid)
    saved.set('mmc-artist-tag-limit', invalid)
    loadTagSettings()
    expect(settings.genreLimit.value).toBe(3)
    expect(settings.artistLimit.value).toBe('release')
  }
})

it.each(['fi', 'en'])(
  'changes tag settings immediately through the settings dialog in %s',
  async (locale) => {
    wrapper = mount(AppSettingsDialog, {
      props: {
        open: true,
        matrixRain: false,
        theme: 'light',
        rainSettings: { speed: 100, brightness: 55, density: 100, characterSpeed: 50 },
      },
      attachTo: document.body,
      global: { plugins: [createI18n({ legacy: false, locale, messages: { fi, en } })] },
    })
    await flushPromises()
    const dialog = new DOMWrapper(document.querySelector('.app-settings-dialog')!)
    expect(dialog.text()).toContain((locale === 'fi' ? fi : en).appSettings.tags)
    expect(dialog.find('.app-settings-name-hint').exists()).toBe(false)
    const messages = (locale === 'fi' ? fi : en).appSettings
    const helpTexts = [
      messages.nameLanguageHelp,
      messages.descriptionLanguageHelp,
      messages.tagsHelp,
    ]
    const helpIcons = dialog.findAll('.app-settings-help-tooltip')
    expect(helpIcons).toHaveLength(3)
    for (const [index, icon] of helpIcons.entries()) {
      expect(dialog.text()).not.toContain(helpTexts[index])
      await icon.trigger('mouseenter')
      const tooltip = new DOMWrapper(document.body).get('[role="tooltip"]')
      expect(tooltip.text()).toBe(helpTexts[index])
      expect(icon.get('.app-settings-help').attributes('aria-describedby')).toBe(
        tooltip.attributes('id'),
      )
      await icon.trigger('mouseleave')
      expect(document.body.querySelector('[role="tooltip"]')).toBeNull()
    }
    await helpIcons[0]!.get('.app-settings-help').trigger('focusin')
    expect(new DOMWrapper(document.body).get('[role="tooltip"]').text()).toBe(
      messages.nameLanguageHelp,
    )
    await helpIcons[0]!.get('.app-settings-help').trigger('focusout')
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull()
    expect(dialog.find('input[name="AllGenreTags"]').exists()).toBe(false)
    expect(dialog.get('select[name="GenreTagMode"]').element).toHaveProperty('value', 'limited')
    expect(dialog.get('input[name="GenreTagCount"]').element).toHaveProperty('value', '3')
    expect(
      dialog
        .get('select[name="GenreTagMode"]')
        .findAll('option')
        .map((option) => option.attributes('value')),
    ).toEqual(['all', 'limited'])
    await dialog.get('input[name="GenreTagCount"]').setValue('0')
    expect(settings.genreLimit.value).toBe(0)
    await dialog.get('select[name="GenreTagMode"]').setValue('all')
    expect(settings.genreLimit.value).toBe('all')
    expect(dialog.find('input[name="GenreTagCount"]').exists()).toBe(false)
    await dialog.get('select[name="GenreTagMode"]').setValue('limited')
    expect(dialog.get('input[name="GenreTagCount"]').element).toHaveProperty('value', '3')
    await dialog.get('select[name="ArtistTagMode"]').setValue('limited')
    await dialog.get('input[name="ArtistTagCount"]').setValue('0')
    expect(settings.artistLimit.value).toBe(0)
    expect(dialog.findAll('input[type="number"]').map((input) => input.attributes('name'))).toEqual(
      ['GenreTagCount', 'ArtistTagCount'],
    )
    await dialog.get('select[name="ArtistTagMode"]').setValue('release')
    expect(settings.artistLimit.value).toBe('release')
  },
)

it.each(['fi', 'en'])(
  'toggles each settings section independently with localized tooltips in %s',
  async (locale) => {
    wrapper = mount(AppSettingsDialog, {
      props: {
        open: true,
        matrixRain: true,
        theme: 'black',
        rainSettings: { speed: 100, brightness: 55, density: 100, characterSpeed: 50 },
      },
      attachTo: document.body,
      global: { plugins: [createI18n({ legacy: false, locale, messages: { fi, en } })] },
    })
    await flushPromises()
    const dialog = new DOMWrapper(document.querySelector('.app-settings-dialog')!)
    const sections = dialog.findAll('.app-settings-section')
    const messages = (locale === 'fi' ? fi : en).appSettings
    expect(sections).toHaveLength(4)
    await dialog.get('select[name="ItemNameLanguage"]').setValue('en')
    for (const section of sections) {
      const button = section.get('.app-settings-section-toggle')
      const panel = section.get('.app-settings-section-panel')
      const tooltip = new DOMWrapper(button.element.closest('.toolbar-tooltip')!)
      expect(button.attributes('aria-controls')).toBe(panel.attributes('id'))
      expect(button.attributes('aria-expanded')).toBe('true')
      expect(button.get('svg').classes()).toContain('app-settings-section-arrow-expanded')
      await tooltip.trigger('mouseenter')
      expect(new DOMWrapper(document.body).get('[role="tooltip"]').text()).toBe(
        messages.hideSettings,
      )
      await button.trigger('click')
      expect(button.attributes('aria-expanded')).toBe('false')
      expect(button.get('svg').classes()).not.toContain('app-settings-section-arrow-expanded')
      expect(panel.attributes('inert')).toBeDefined()
      expect(panel.attributes('aria-hidden')).toBe('true')
      expect(panel.isVisible()).toBe(false)
      expect(dialog.findAll('.app-settings-section-toggle[aria-expanded="true"]')).toHaveLength(3)
      await tooltip.trigger('mouseenter')
      expect(new DOMWrapper(document.body).get('[role="tooltip"]').text()).toBe(
        messages.showSettings,
      )
      await button.trigger('click')
      expect(panel.attributes('inert')).toBeUndefined()
      expect(panel.isVisible()).toBe(true)
    }
    expect(dialog.get('select[name="ItemNameLanguage"]').element).toHaveProperty('value', 'en')
  },
)

it.each(['fi', 'en'])(
  'shows only hidden names in the animated summary tooltip in %s',
  async (locale) => {
    const item: CollectionItem = {
      id: 1,
      name: 'Album',
      mediaType: 5,
      mediaFormat: 7,
      info: null,
      music: { ...music, genres },
    }
    settings.artistLimit.value = 1
    wrapper = mount(HiddenTagSummary, {
      props: { item },
      global: { plugins: [createI18n({ legacy: false, locale, messages: { fi, en } })] },
    })
    expect(wrapper.get('.hidden-tag-summary').text()).toBe('+3')
    await wrapper.get('.hidden-tag-tooltip').trigger('mouseenter')
    const tooltip = new DOMWrapper(document.body).get('[role="tooltip"]')
    expect(tooltip.text()).toContain((locale === 'fi' ? fi : en).tagSummary.genres + ': Adventure')
    expect(tooltip.text()).toContain((locale === 'fi' ? fi : en).tagSummary.artists + ': Second')
    expect(tooltip.text()).not.toContain('First')
    expect(tooltip.text()).toContain('Second, Guest')
    expect(tooltip.findAll('strong').map((heading) => heading.text())).toEqual([
      (locale === 'fi' ? fi : en).tagSummary.genres + ':',
      (locale === 'fi' ? fi : en).tagSummary.artists + ':',
    ])
    expect(tooltip.findAll('br')).toHaveLength(2)
    expect(wrapper.get('.hidden-tag-summary').attributes('aria-describedby')).toBe(
      tooltip.attributes('id'),
    )
    await wrapper.get('.hidden-tag-tooltip').trigger('mouseleave')
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull()
    settings.genreLimit.value = 'all'
    settings.artistLimit.value = 'release'
    await flushPromises()
    expect(wrapper.find('.hidden-tag-summary').exists()).toBe(false)
    settings.genreLimit.value = 0
    settings.artistLimit.value = 0
    await flushPromises()
    expect(wrapper.get('.hidden-tag-summary').text()).toBe('+7')
    await wrapper.get('.hidden-tag-tooltip').trigger('mouseenter')
    expect(new DOMWrapper(document.body).get('[role="tooltip"]').text()).toContain(
      'Fiction, Science Fiction, Space Opera, Adventure',
    )
  },
)

it('reactively limits table tags while keeping hidden genres and artists searchable and filterable', async () => {
  vi.stubGlobal('scrollTo', vi.fn())
  const items: CollectionItem[] = [
    {
      id: 1,
      name: 'Book',
      mediaType: 6,
      mediaFormat: 11,
      info: null,
      book: { ...emptyBook(), genres },
    },
    { id: 2, name: 'Album', mediaType: 5, mediaFormat: 7, info: null, music },
  ]
  wrapper = mount(CollectionTable, {
    props: { items, category: 'all', loading: false, error: false },
    global: {
      plugins: [createI18n({ legacy: false, locale: 'en', messages: { fi, en } })],
      stubs: { transition: true, 'transition-group': false },
    },
  })
  expect(wrapper.findAll('.genre-badge')).toHaveLength(3)
  expect(wrapper.findAll('.music-artist-badge')).toHaveLength(2)
  expect(
    wrapper
      .get('tr[data-item-id="1"] .collection-tag-track')
      .element.lastElementChild?.classList.contains('hidden-tag-tooltip'),
  ).toBe(true)
  expect(wrapper.get('tr[data-item-id="1"] .hidden-tag-summary').text()).toBe('+1')
  settings.genreLimit.value = 'all'
  settings.artistLimit.value = 1
  await flushPromises()
  expect(wrapper.findAll('.genre-badge')).toHaveLength(4)
  expect(wrapper.findAll('.music-artist-badge')).toHaveLength(1)
  expect(wrapper.find('tr[data-item-id="1"] .hidden-tag-summary').exists()).toBe(false)
  expect(wrapper.get('tr[data-item-id="2"] .hidden-tag-summary').text()).toBe('+2')
  settings.genreLimit.value = 0
  settings.artistLimit.value = 0
  await flushPromises()
  expect(wrapper.findAll('.genre-badge')).toHaveLength(0)
  expect(wrapper.findAll('.music-artist-badge')).toHaveLength(0)
  expect(wrapper.get('tr[data-item-id="1"] .hidden-tag-summary').text()).toBe('+4')
  expect(wrapper.get('tr[data-item-id="2"] .hidden-tag-summary').text()).toBe('+3')
  await wrapper.get('.collection-filters-toggle').trigger('click')
  await wrapper.get('select[name="Filtergenres"]').setValue('Google Books:genres:adventure')
  expect(
    wrapper
      .findAll('tbody tr[data-item-id]:not([aria-hidden="true"])')
      .map((row) => row.attributes('data-item-id')),
  ).toEqual(['1'])
  await wrapper.get('.collection-filters-clear').trigger('click')
  await wrapper.get('input[type="search"]').setValue('Guest')
  expect(
    wrapper
      .findAll('tbody tr[data-item-id]:not([aria-hidden="true"])')
      .map((row) => row.attributes('data-item-id')),
  ).toEqual(['2'])
})
