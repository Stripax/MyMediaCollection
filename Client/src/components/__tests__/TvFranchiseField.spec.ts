import { afterEach, describe, expect, it, vi } from 'vitest'
import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import TvFranchiseField from '../TvFranchiseField.vue'
import CollectionItemDialog from '../CollectionItemDialog.vue'
import TmdbImportDialog from '../TmdbImportDialog.vue'
import { useSnackbar } from '../../composables/useSnackbar'
import fi from '../../lang/fi.json'
import en from '../../lang/en.json'

let wrapper: VueWrapper | undefined
const franchise = { source: 'TV' as const, id: 7, name: 'Stargate' }
const plugins = (locale = 'fi') => [createI18n({ legacy: false, locale, messages: { fi, en } })]
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status })
afterEach(() => {
  wrapper?.unmount()
  useSnackbar().dismiss()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

describe('TV franchise selection', () => {
  it('refreshes available franchises when the form is reopened', async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(json([franchise]))
      .mockResolvedValueOnce(json([franchise, { source: 'TV', id: 8, name: 'Star Trek' }]))
    vi.stubGlobal('fetch', request)
    wrapper = mount(TvFranchiseField, {
      props: { modelValue: {}, sessionKey: 'first' },
      global: { plugins: plugins() },
    })
    await wrapper.get('.tv-franchise-field').trigger('focusin')
    await flushPromises()
    expect(wrapper.get('select').text()).not.toContain('Star Trek')
    await wrapper.setProps({ sessionKey: 'second' })
    await wrapper.get('.tv-franchise-field').trigger('focusin')
    await flushPromises()
    expect(wrapper.get('select').text()).toContain('Star Trek')
    expect(request).toHaveBeenCalledTimes(2)
  })
  it.each(['fi', 'en'])(
    'loads existing choices lazily, selects, creates and clears in %s',
    async (locale) => {
      const request = vi.fn().mockResolvedValue(json([franchise]))
      vi.stubGlobal('fetch', request)
      wrapper = mount(TvFranchiseField, {
        props: { modelValue: {} },
        global: { plugins: plugins(locale) },
      })
      expect(request).not.toHaveBeenCalled()
      await wrapper.get('.tv-franchise-field').trigger('focusin')
      await flushPromises()
      await wrapper.get('select').setValue('7')
      expect(wrapper.emitted('update:modelValue')?.slice(-1)[0]).toEqual([{ id: 7 }])
      await wrapper.setProps({ modelValue: { id: 7 } })
      await wrapper.get('select').setValue('new')
      await wrapper.setProps({ modelValue: { name: '' } })
      expect(wrapper.get('input').element.closest('label')?.textContent).toContain(
        (locale === 'fi' ? fi : en).tvFranchises.newName,
      )
      await wrapper.get('input').setValue('New franchise')
      expect(wrapper.emitted('update:modelValue')?.slice(-1)[0]).toEqual([{ name: 'New franchise' }])
      await wrapper.get('select').setValue('')
      expect(wrapper.emitted('update:modelValue')?.slice(-1)[0]).toEqual([{}])
      expect(request).toHaveBeenCalledExactlyOnceWith(
        '/api/tv-franchises',
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      )
    },
  )

  it('retains the current franchise if loading fails and permits retry', async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(json({}, 503))
      .mockResolvedValueOnce(json([franchise]))
    vi.stubGlobal('fetch', request)
    wrapper = mount(TvFranchiseField, {
      props: { modelValue: { id: 7 }, current: franchise },
      global: { plugins: plugins() },
    })
    await wrapper.get('.tv-franchise-field').trigger('focusin')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain(fi.tvFranchises.loadError)
    expect(wrapper.get('select').text()).toContain('Stargate')
    expect((wrapper.get('select').element as HTMLSelectElement).value).toBe('7')
    await wrapper.get('[role="alert"] button').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('creates a new franchise with a manually added series and validates its name', async () => {
    const request = vi.fn().mockResolvedValue(json({ id: 42, name: 'SG-1' }))
    vi.stubGlobal('fetch', request)
    wrapper = mount(CollectionItemDialog, {
      props: { category: 'tvSeries' },
      attachTo: document.body,
      global: { plugins: plugins(), stubs: { transition: false } },
    })
    await wrapper.get('.collection-add-button').trigger('click')
    await flushPromises()
    const dialog = new DOMWrapper(document.querySelector<HTMLElement>('[role="dialog"]')!)
    await dialog.get('input[name="Name"]').setValue('SG-1')
    await dialog.get('select[name="TvFranchise"]').setValue('new')
    await dialog.get('form').trigger('submit')
    expect(request).not.toHaveBeenCalled()
    expect(dialog.get('.item-form-error').text()).toBe(fi.tvFranchises.nameRequired)
    await dialog.get('input[name="NewTvFranchiseName"]').setValue('Stargate')
    await dialog.get('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper!.emitted('saved')).toHaveLength(1))
    expect(request.mock.calls[0]![0]).toBe('/api/collection')
    expect(JSON.parse(request.mock.calls[0]![1].body).TvFranchise).toEqual({ name: 'Stargate' })
  })

  it('can clear a series franchise when editing while retaining the series category', async () => {
    const request = vi.fn().mockResolvedValue(json({ id: 42, name: 'Atlantis' }))
    vi.stubGlobal('fetch', request)
    wrapper = mount(CollectionItemDialog, {
      props: {
        item: {
          id: 42,
          name: 'Atlantis',
          mediaType: 2,
          mediaFormat: 2,
          info: null,
          tvFranchise: franchise,
        },
      },
      attachTo: document.body,
      global: { plugins: plugins(), stubs: { transition: false } },
    })
    await wrapper.get('.collection-edit-button').trigger('click')
    await flushPromises()
    const dialog = new DOMWrapper(document.querySelector<HTMLElement>('[role="dialog"]')!)
    expect((dialog.get('select[name="TvFranchise"]').element as HTMLSelectElement).value).toBe('7')
    await dialog.get('select[name="TvFranchise"]').setValue('')
    await dialog.get('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper!.emitted('saved')).toHaveLength(1))
    const body = JSON.parse(request.mock.calls[0]![1].body)
    expect(body.TvFranchise).toEqual({})
    expect(body.MediaType).toBe(2)
    expect(request.mock.calls[0]![1].method).toBe('PUT')
  })

  it('includes an existing franchise in TMDB TV imports', async () => {
    vi.stubGlobal('scrollTo', vi.fn())
    const series = {
      tmdbId: 2290,
      mediaType: 2,
      language: 'fi-FI',
      title: 'Atlantis',
      originalTitle: 'Atlantis',
      overview: 'Description',
      releaseDate: '2004-07-15',
      posterPath: '/atlantis.jpg',
      numberOfSeasons: 5,
      numberOfEpisodes: 100,
      seasons: [],
    }
    const request = vi
      .fn()
      .mockImplementation((url: string) =>
        Promise.resolve(
          json(
            url.includes('/search?')
              ? { page: 1, totalPages: 1, results: [series] }
              : url.includes('/details?')
                ? series
                : url === '/api/tv-franchises'
                  ? [franchise]
                  : { id: 42, name: 'Atlantis' },
          ),
        ),
      )
    vi.stubGlobal('fetch', request)
    wrapper = mount(TmdbImportDialog, {
      props: { category: 'tvSeries' },
      attachTo: document.body,
      global: { plugins: plugins(), stubs: { transition: false } },
    })
    await wrapper.get('.tmdb-add-button').trigger('click')
    await flushPromises()
    const dialog = new DOMWrapper(document.querySelector<HTMLElement>('[role="dialog"]')!)
    await dialog.get('input[name="TmdbQuery"]').setValue('Atlantis')
    await dialog.get('.tmdb-search-form').trigger('submit')
    await flushPromises()
    await dialog.get('.tmdb-result').trigger('click')
    await flushPromises()
    await dialog.get('.tv-franchise-field').trigger('focusin')
    await flushPromises()
    await dialog.get('select[name="TvFranchise"]').setValue('7')
    await dialog.get('.tmdb-import-form').trigger('submit')
    await vi.waitFor(() =>
      expect(request.mock.calls.some((call) => call[0] === '/api/tmdb/import')).toBe(true),
    )
    const call = request.mock.calls.find((call) => call[0] === '/api/tmdb/import')!
    expect(JSON.parse(call[1].body).item.tvFranchise).toEqual({ id: 7 })
    await vi.waitFor(() => expect(wrapper!.emitted('saved')).toHaveLength(1))
  })
})
