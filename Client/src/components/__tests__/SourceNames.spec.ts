import { afterEach, expect, it, vi } from 'vitest'
import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import CollectionItemDialog from '../CollectionItemDialog.vue'
import BookDetails from '../BookDetails.vue'
import MusicDetails from '../MusicDetails.vue'
import { emptyBook } from '../../models/books'
import { emptyMusic } from '../../models/music'
import { displayItemName } from '../../models/itemNames'
import type { CollectionItem } from '../../models/collection'
import { useSnackbar } from '../../composables/useSnackbar'
import fi from '../../lang/fi.json'
import en from '../../lang/en.json'

let wrapper: VueWrapper | undefined
const book: CollectionItem = {
  id: 1,
  name: 'Custom name',
  mediaType: 6,
  mediaFormat: 11,
  info: null,
  book: {
    ...emptyBook(),
    googlebooksId: 'book-A',
    title: 'Provider title',
    subtitle: 'Provider subtitle',
  },
}
const music: CollectionItem = {
  id: 2,
  name: 'Custom name',
  mediaType: 5,
  mediaFormat: 7,
  info: null,
  music: { ...emptyMusic(), discogsId: 100, title: 'Provider title', artist: 'Artist' },
}
afterEach(() => {
  wrapper?.unmount()
  useSnackbar().dismiss()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

it.each(
  ['fi', 'en'].flatMap((locale) => [
    { locale, item: book, source: 'Google Books' },
    { locale, item: music, source: 'Discogs' },
  ]),
)(
  'shows the saved $source title separately from custom names in $locale',
  async ({ locale, item }) => {
    vi.stubGlobal('scrollTo', vi.fn())
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
        unobserve() {}
      },
    )
    const saved = { ...item, name: 'Another display name' }
    const request = vi.fn().mockResolvedValue(new Response(JSON.stringify(saved)))
    vi.stubGlobal('fetch', request)
    wrapper = mount(CollectionItemDialog, {
      props: { item },
      attachTo: document.body,
      global: {
        plugins: [createI18n({ legacy: false, locale, messages: { fi, en } })],
        stubs: { transition: false },
      },
    })
    await wrapper.get('.collection-edit-button').trigger('click')
    await flushPromises()
    const dialog = new DOMWrapper(document.querySelector('.item-dialog-edit')!)
    expect(dialog.get('input[name="Name"]').element).toHaveProperty('value', 'Custom name')
    expect(dialog.get('.source-name-row dt').text()).toBe(
      (locale === 'fi' ? fi : en).sourceMetadata.name,
    )
    expect(dialog.get('.source-name-row dd').text()).toBe('Provider title')
    await dialog.get('input[name="Name"]').setValue('Another display name')
    expect(dialog.get('.source-name-row dd').text()).toBe('Provider title')
    await dialog.get('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper!.emitted('saved')).toHaveLength(1))
    expect(JSON.parse(request.mock.calls[0]![1].body).Name).toBe('Another display name')
    expect(displayItemName(saved, locale)).toBe(
      item.mediaType === 5 ? 'Artist - Another display name' : 'Another display name',
    )
    expect(item.book?.title ?? item.music?.title).toBe('Provider title')
  },
)

it('does not label manually entered book metadata as a provider title', () => {
  wrapper = mount(BookDetails, {
    props: { book: { ...emptyBook(), title: 'Manual book' } },
    global: { plugins: [createI18n({ legacy: false, locale: 'fi', messages: { fi, en } })] },
  })
  expect(wrapper.find('.source-name-row').exists()).toBe(false)
})
it('does not label manually entered music metadata as a provider title', () => {
  wrapper = mount(MusicDetails, {
    props: { music: { ...emptyMusic(), title: 'Manual album' } },
    global: { plugins: [createI18n({ legacy: false, locale: 'en', messages: { fi, en } })] },
  })
  expect(wrapper.find('.source-name-row').exists()).toBe(false)
})
