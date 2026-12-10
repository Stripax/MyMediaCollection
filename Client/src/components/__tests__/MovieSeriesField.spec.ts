import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import CatalogFranchiseField from '../CatalogFranchiseField.vue'
import TmdbImportDialog from '../TmdbImportDialog.vue'
import type { ManualGroupSelection } from '../../models/catalogGroups'
import en from '../../lang/en.json'
import fi from '../../lang/fi.json'

let wrapper: VueWrapper | undefined
const dune = { source: 'TMDB' as const, id: 726871, name: 'Dune Collection' }
const local = { source: 'LOCAL' as const, id: 2, name: 'Dune universe' }
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const plugins = (locale = 'en') => [createI18n({ legacy: false, locale, messages: { en, fi } })]
beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation(() => Promise.resolve(json([dune, local]))),
  )
})
afterEach(() => {
  wrapper?.unmount()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})
function field(providerGroups = [dune], locale = 'en') {
  const app = mount(CatalogFranchiseField, {
    attachTo: document.body,
    props: {
      modelValue: [] as ManualGroupSelection[],
      providerGroups,
      sessionKey: 'one',
      'onUpdate:modelValue': (value: ManualGroupSelection[]) =>
        wrapper!.setProps({ modelValue: value }),
    },
    global: { plugins: plugins(locale) },
  })
  wrapper = app
  return app
}
async function type(app: VueWrapper, text: string) {
  ;(app.get('input[name="MovieSeries"]').element as HTMLInputElement).focus()
  await flushPromises()
  await app.get('input[name="MovieSeries"]').setValue(text)
  await flushPromises()
}
it.each(['fi', 'en'])(
  'prefills the editable TMDB movie series and uses translated labels in %s',
  async (locale) => {
    const app = field([dune], locale)
    expect((app.get('input').element as HTMLInputElement).value).toBe(dune.name)
    expect(app.get('.movie-series-label').text()).toBe(
      (locale === 'fi' ? fi : en).manualFranchises.movie.label,
    )
    expect(app.find('.manual-franchise-add').exists()).toBe(false)
    await type(app, 'Custom movie series')
    expect(app.get('.manual-franchise-add').text()).toBe(
      (locale === 'fi' ? fi : en).manualFranchises.movie.add,
    )
    await type(app, dune.name)
    expect(app.find('.manual-franchise-add').exists()).toBe(false)
    app.vm.commit()
    await flushPromises()
    expect(app.emitted('update:modelValue')?.[0]?.[0]).toEqual([dune])
    expect(app.find('.manual-franchise-add').exists()).toBe(false)
  },
)
it('filters existing series while typing and preserves the ID of the chosen series', async () => {
  const app = field()
  await type(app, 'universe')
  const body = new DOMWrapper(document.body)
  expect(body.findAll('[role="option"]').map((option) => option.text())).toEqual([
    local.name,
    en.manualFranchises.movie.create,
  ])
  await body.get(`[role="option"][data-value="LOCAL:2"]`).trigger('click')
  await flushPromises()
  expect((app.get('input').element as HTMLInputElement).value).toBe(local.name)
  await app.get('.manual-franchise-add').trigger('click')
  expect(app.emitted('update:modelValue')?.[0]?.[0]).toEqual([local])
})
it('offers a new series for an unknown name and creates it only on commit', async () => {
  const app = field([])
  expect(app.find('.manual-franchise-add').exists()).toBe(false)
  await type(app, 'My new series')
  const body = new DOMWrapper(document.body)
  expect(body.get('[role="option"][data-value="new"]').text()).toBe(
    en.manualFranchises.movie.create,
  )
  await body.get('[role="option"][data-value="new"]').trigger('click')
  await flushPromises()
  expect((app.get('input').element as HTMLInputElement).value).toBe('My new series')
  expect(app.emitted('update:modelValue')).toBeUndefined()
  app.vm.commit()
  await flushPromises()
  expect(app.emitted('update:modelValue')?.[0]?.[0]).toEqual([{ name: 'My new series' }])
})
it('does not offer creation for a normalized exact match or show an add button for whitespace', async () => {
  const app = field([])
  await type(app, '  dune collection  ')
  expect(document.querySelector('[role="option"][data-value="new"]')).toBeNull()
  await app.get('.manual-franchise-add').trigger('click')
  expect(app.emitted('update:modelValue')?.[0]?.[0]).toEqual([dune])
  await type(app, '  ')
  expect(app.find('.manual-franchise-add').exists()).toBe(false)
})
it('accepts late provider details without overwriting user input and resets for another title', async () => {
  const app = field([])
  await app.setProps({ providerGroups: [dune] })
  expect((app.get('input').element as HTMLInputElement).value).toBe(dune.name)
  await type(app, 'My correction')
  await app.setProps({ providerGroups: [{ ...dune, name: 'New provider translation' }] })
  expect((app.get('input').element as HTMLInputElement).value).toBe('My correction')
  await app.setProps({ sessionKey: 'two', providerGroups: [] })
  expect((app.get('input').element as HTMLInputElement).value).toBe('')
  expect(app.find('.manual-franchise-add').exists()).toBe(false)
})
it('prefills a TMDB import and saves an edited series name through the existing import API', async () => {
  const movie = { tmdbId: 1, title: 'Dune', mediaType: 1, overview: 'Overview', groups: [dune] }
  const request = vi.fn(async (url: string, _options?: RequestInit) =>
    url.includes('/search?')
      ? json({ results: [movie], page: 1, totalPages: 1 })
      : url.includes('/catalog-groups')
        ? json([dune, local])
        : json({ id: 1 }),
  )
  vi.stubGlobal('fetch', request)
  wrapper = mount(TmdbImportDialog, {
    props: { category: 'movies' },
    attachTo: document.body,
    global: { plugins: plugins() },
  })
  await wrapper.get('.tmdb-add-button').trigger('click')
  await flushPromises()
  const dialog = new DOMWrapper(document.querySelector('[role="dialog"]')!)
  await dialog.get('input[name="TmdbQuery"]').setValue('Dune')
  await dialog.get('.tmdb-search-form').trigger('submit')
  await flushPromises()
  await dialog.get('.tmdb-result').trigger('click')
  await flushPromises()
  const input = dialog.get('input[name="MovieSeries"]')
  expect((input.element as HTMLInputElement).value).toBe(dune.name)
  ;(input.element as HTMLInputElement).focus()
  await flushPromises()
  await input.setValue('Custom Dune series')
  await flushPromises()
  await dialog.get('.tmdb-import-form').trigger('submit')
  await flushPromises()
  const saved = request.mock.calls.find(([url]) => url === '/api/tmdb/import')!
  expect(JSON.parse(saved[1]!.body as string).item.manualGroups).toEqual([
    { name: 'Custom Dune series' },
  ])
})
