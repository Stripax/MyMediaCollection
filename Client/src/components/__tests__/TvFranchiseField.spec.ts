import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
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
async function typeFranchise(dialog: DOMWrapper<Element> | VueWrapper, name: string) {
  const input = dialog.get('input[name="TvFranchise"]')
  ;(input.element as HTMLInputElement).focus()
  await flushPromises()
  await input.setValue(name)
  await flushPromises()
}
function mountField(locale = 'fi', current = false) {
  const app = mount(TvFranchiseField, {
    props: {
      modelValue: current ? { id: 7 } : {},
      current: current ? franchise : null,
      sessionKey: 'first',
      'onUpdate:modelValue': (value: { id?: number; name?: string }) =>
        wrapper!.setProps({ modelValue: value }),
    },
    attachTo: document.body,
    global: { plugins: plugins(locale) },
  })
  wrapper = app
  return app
}
const options = () =>
  Array.from(document.querySelectorAll('[role="option"]')).map((item) => item.textContent?.trim())
describe('TV franchise selection', () => {
  it.each(['fi', 'en'])(
    'shows Add only for a changed name and confirms the selection in %s',
    async (locale) => {
      const request = vi.fn().mockResolvedValue(json([franchise]))
      vi.stubGlobal('fetch', request)
      const app = mountField(locale, true)
      expect(app.find('.tv-franchise-add').exists()).toBe(false)
      await typeFranchise(app, 'A new franchise')
      expect(app.get('.tv-franchise-add').text()).toBe((locale === 'fi' ? fi : en).tvFranchises.add)
      await typeFranchise(app, franchise.name)
      expect(app.find('.tv-franchise-add').exists()).toBe(false)
      await typeFranchise(app, '   ')
      expect(app.find('.tv-franchise-add').exists()).toBe(false)
      await typeFranchise(app, '  A new franchise  ')
      await app.get('.tv-franchise-add').trigger('click')
      await flushPromises()
      expect(app.props('modelValue')).toEqual({ name: 'A new franchise' })
      expect(app.find('.tv-franchise-add').exists()).toBe(false)
      expect(app.get('input').attributes('aria-expanded')).toBe('false')
      expect(request).toHaveBeenCalledTimes(1)
      expect(request.mock.calls[0]![0]).toBe('/api/tv-franchises')
    },
  )
  it('shows Add for a new name in an empty field and resets when reopened', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json([franchise])))
    const app = mountField()
    expect(app.find('.tv-franchise-add').exists()).toBe(false)
    await typeFranchise(app, 'New franchise')
    expect(app.find('.tv-franchise-add').exists()).toBe(true)
    await app.get('.tv-franchise-add').trigger('click')
    await flushPromises()
    expect(app.find('.tv-franchise-add').exists()).toBe(false)
    await app.setProps({ sessionKey: 'second', modelValue: {} })
    expect((app.get('input').element as HTMLInputElement).value).toBe('')
    expect(app.find('.tv-franchise-add').exists()).toBe(false)
    await typeFranchise(app, 'Another franchise')
    expect(app.find('.tv-franchise-add').exists()).toBe(true)
  })
  it('refreshes available franchises when the form is reopened', async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(json([franchise]))
      .mockResolvedValueOnce(json([franchise, { source: 'TV', id: 8, name: 'Star Trek' }]))
    vi.stubGlobal('fetch', request)
    const app = mountField()
    await typeFranchise(app, 'Star')
    expect(options()).not.toContain('Star Trek')
    await app.setProps({ sessionKey: 'second', modelValue: {} })
    await app.get('input').trigger('blur')
    await app.get('.tv-franchise-field').trigger('focusin')
    await flushPromises()
    await typeFranchise(app, 'Star')
    expect(options()).toContain('Star Trek')
    expect(request).toHaveBeenCalledTimes(2)
  })
  it.each(['fi', 'en'])(
    'searches, selects, creates and clears franchises in %s',
    async (locale) => {
      const request = vi
        .fn()
        .mockResolvedValue(json([franchise, { source: 'TV', id: 8, name: 'Star Trek' }]))
      vi.stubGlobal('fetch', request)
      const app = mountField(locale)
      expect(request).not.toHaveBeenCalled()
      await typeFranchise(app, 'gate')
      expect(options()).toContain('Stargate')
      expect(options()).not.toContain('Star Trek')
      await new DOMWrapper(document.body).get('[role="option"][data-value="7"]').trigger('click')
      await flushPromises()
      expect(app.emitted('update:modelValue')?.slice(-1)[0]).toEqual([{ id: 7 }])
      expect((app.get('input').element as HTMLInputElement).value).toBe('Stargate')
      await typeFranchise(app, 'New franchise')
      expect(options()).toContain((locale === 'fi' ? fi : en).tvFranchises.create)
      await new DOMWrapper(document.body).get('[role="option"][data-value="new"]').trigger('click')
      await flushPromises()
      expect(app.emitted('update:modelValue')?.slice(-1)[0]).toEqual([{ name: 'New franchise' }])
      await typeFranchise(app, '')
      expect(app.emitted('update:modelValue')?.slice(-1)[0]).toEqual([{}])
      expect(request).toHaveBeenCalledExactlyOnceWith(
        '/api/tv-franchises',
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      )
    },
  )
  it('reuses an exact existing name instead of offering a duplicate franchise', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json([franchise])))
    const app = mountField()
    await typeFranchise(app, '  stargate  ')
    expect(app.props('modelValue')).toEqual({ id: 7 })
    expect(document.querySelector('[role="option"][data-value="new"]')).toBeNull()
  })
  it('retains the current franchise if loading fails and permits retry', async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(json({}, 503))
      .mockResolvedValueOnce(json([franchise]))
    vi.stubGlobal('fetch', request)
    const app = mountField('fi', true)
    ;(app.get('input').element as HTMLInputElement).focus()
    await flushPromises()
    expect(app.get('[role="alert"]').text()).toContain(fi.tvFranchises.loadError)
    expect((app.get('input').element as HTMLInputElement).value).toBe('Stargate')
    await app.get('[role="alert"] button').trigger('click')
    await flushPromises()
    expect(app.find('[role="alert"]').exists()).toBe(false)
    expect(request).toHaveBeenCalledTimes(2)
  })
  it('creates a new franchise with a manually added series and validates its name', async () => {
    const request = vi.fn(async (url: string, _options?: RequestInit) =>
      json(url === '/api/tv-franchises' ? [] : { id: 42, name: 'SG-1' }),
    )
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
    await typeFranchise(dialog, 'Stargate')
    await dialog.get('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper!.emitted('saved')).toHaveLength(1))
    expect(request.mock.calls.some(([url]) => url === '/api/collection')).toBe(true)
    expect(
      JSON.parse(request.mock.calls.find(([url]) => url === '/api/collection')![1]!.body as string)
        .TvFranchise,
    ).toEqual({ name: 'Stargate' })
  })

  it('can clear a series franchise when editing while retaining the series category', async () => {
    const request = vi.fn(async (url: string, _options?: RequestInit) =>
      json(url === '/api/tv-franchises' ? [franchise] : { id: 42, name: 'Atlantis' }),
    )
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
    expect((dialog.get('input[name="TvFranchise"]').element as HTMLInputElement).value).toBe(
      'Stargate',
    )
    await typeFranchise(dialog, '')
    await dialog.get('form').trigger('submit')
    await vi.waitFor(() => expect(wrapper!.emitted('saved')).toHaveLength(1))
    const update = request.mock.calls.find(([url]) => url === '/api/collection/42')!
    const body = JSON.parse(update[1]!.body as string)
    expect(body.TvFranchise).toEqual({})
    expect(body.MediaType).toBe(2)
    expect(update[1]!.method).toBe('PUT')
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
    await typeFranchise(dialog, 'Stargate')
    await dialog.get('.tmdb-import-form').trigger('submit')
    await vi.waitFor(() =>
      expect(request.mock.calls.some((call) => call[0] === '/api/tmdb/import')).toBe(true),
    )
    const call = request.mock.calls.find((call) => call[0] === '/api/tmdb/import')!
    expect(JSON.parse(call[1].body).item.tvFranchise).toEqual({ id: 7 })
    await vi.waitFor(() => expect(wrapper!.emitted('saved')).toHaveLength(1))
  })
})
