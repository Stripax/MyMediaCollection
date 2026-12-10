import { afterEach, expect, it, vi } from 'vitest'
import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import CoverPreview from '../CoverPreview.vue'
import CollectionItemDialog from '../CollectionItemDialog.vue'
import fi from '../../lang/fi.json'
import en from '../../lang/en.json'

let wrapper: VueWrapper | undefined
const global = (locale = 'fi') => ({
  plugins: [createI18n({ legacy: false, locale, messages: { fi, en } })],
  stubs: { transition: false },
})
afterEach(() => {
  wrapper?.unmount()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

it.each(['fi', 'en'])(
  'opens a larger cover, falls back on loading errors and closes in %s',
  async (locale) => {
    wrapper = mount(CoverPreview, {
      props: { src: 'https://image.tmdb.org/t/p/w185/cover.jpg', name: 'Movie' },
      attachTo: document.body,
      global: global(locale),
    })
    expect(wrapper.get('.cover-preview-trigger').text()).toBe(
      (locale === 'fi' ? fi : en).coverPreview.open,
    )
    await wrapper.get('.cover-preview-trigger').trigger('click')
    await flushPromises()
    const viewer = new DOMWrapper(document.querySelector('.cover-viewer')!)
    expect(viewer.get('img').attributes('src')).toBe(
      'https://image.tmdb.org/t/p/original/cover.jpg',
    )
    await viewer.get('img').trigger('error')
    expect(viewer.get('img').attributes('src')).toBe('https://image.tmdb.org/t/p/w185/cover.jpg')
    await viewer.get('.item-dialog-cancel').trigger('click')
    await flushPromises()
    await vi.waitFor(() => expect(document.querySelector('.cover-viewer')).toBeNull())
  },
)

it('retains the editor and unsaved form values behind the cover viewer', async () => {
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  wrapper = mount(CollectionItemDialog, {
    props: {
      item: {
        id: 1,
        name: 'Original name',
        mediaType: 1,
        mediaFormat: 2,
        info: null,
        tmdbId: 1,
        posterPath: '/cover.jpg',
      },
    },
    attachTo: document.body,
    global: global(),
  })
  await wrapper.get('.collection-edit-button').trigger('click')
  await flushPromises()
  const editor = new DOMWrapper(document.querySelector('.item-dialog-edit')!)
  await editor.get('input[name="Name"]').setValue('Unsaved name')
  await editor.get('.cover-preview-trigger').trigger('click')
  await flushPromises()
  expect(document.querySelector('.cover-viewer')).not.toBeNull()
  expect(document.querySelector('.item-dialog-edit')).toBe(editor.element)
  const viewer = new DOMWrapper(document.querySelector('.cover-viewer')!)
  await viewer.get('.item-dialog-cancel').trigger('click')
  await flushPromises()
  await vi.waitFor(() => expect(document.querySelector('.cover-viewer')).toBeNull())
  expect(document.querySelector('.item-dialog-edit')).toBe(editor.element)
  expect(editor.get('input[name="Name"]').element).toHaveProperty('value', 'Unsaved name')
})
