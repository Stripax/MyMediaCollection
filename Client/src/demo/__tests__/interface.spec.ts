import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import CatalogImportDialog from '../../components/CatalogImportDialog.vue'
import BookImportDialog from '../../components/BookImportDialog.vue'
import CollectionView from '../../views/CollectionView.vue'
import { createAppRouter } from '../../router'
import { createMemoryHistory } from 'vue-router'
import { createDemoApi } from '../api'
import { enableDemo } from '../transport'
import { useSnackbar } from '../../composables/useSnackbar'
import fi from '../../lang/fi.json'
import en from '../../lang/en.json'
import seed from '../collection.json'

afterEach(() => {
  useSnackbar().dismiss()
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})
const i18n = () => createI18n({ legacy: false, locale: 'fi', messages: { fi, en } })

describe('Public demo interface', () => {
  it.each(['tmdb', 'igdb', 'bgg', 'discogs'] as const)(
    'shows a snackbar instead of opening the %s search',
    async (source) => {
      enableDemo(createDemoApi().request)
      const network = vi
        .spyOn(globalThis, 'fetch')
        .mockRejectedValue(new Error('Network forbidden'))
      const wrapper = mount(CatalogImportDialog, {
        props: { category: 'all', source },
        global: { plugins: [i18n()] },
        attachTo: document.body,
      })
      try {
        await wrapper.get('button.catalog-add-button').trigger('click')
        expect(useSnackbar().notice.value?.messageKey).toBe('demo.searchUnavailable')
        expect(useSnackbar().notice.value?.type).toBe('error')
        expect(document.querySelector('[role="dialog"]')).toBeNull()
        expect(network).not.toHaveBeenCalled()
      } finally {
        wrapper.unmount()
      }
    },
  )

  it('blocks Google Books imports with the same demo snackbar', async () => {
    enableDemo(createDemoApi().request)
    const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network forbidden'))
    const wrapper = mount(BookImportDialog, {
      global: { plugins: [i18n()] },
      attachTo: document.body,
    })
    try {
      await wrapper.get('button.books-add-button').trigger('click')
      expect(useSnackbar().notice.value?.messageKey).toBe('demo.searchUnavailable')
      expect(document.querySelector('[role="dialog"]')).toBeNull()
      expect(network).not.toHaveBeenCalled()
    } finally {
      wrapper.unmount()
    }
  })

  it('loads the real collection view from the demo transport with no backend', async () => {
    vi.stubGlobal('scrollTo', vi.fn())
    enableDemo(createDemoApi().request)
    const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network forbidden'))
    const router = createAppRouter(createMemoryHistory())
    await router.push('/collection/all')
    await router.isReady()
    const wrapper = mount(CollectionView, {
      props: { category: 'all' },
      global: { plugins: [i18n(), router] },
    })
    try {
      await flushPromises()
      expect(wrapper.text()).toContain(seed[0]!.name)
      expect(wrapper.find('table').exists()).toBe(true)
      expect(network).not.toHaveBeenCalled()
    } finally {
      wrapper.unmount()
      vi.unstubAllGlobals()
    }
  })
})
