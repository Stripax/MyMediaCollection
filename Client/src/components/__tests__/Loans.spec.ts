import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import LoanListDialog from '../LoanListDialog.vue'
import CollectionTable from '../CollectionTable.vue'
import { useLoanList } from '../../composables/useLoanList'
import { useSnackbar } from '../../composables/useSnackbar'
import { physicalVersions, type LoanEntry } from '../../models/loans'
import type { CollectionItem } from '../../models/collection'
import fi from '../../lang/fi.json'
import en from '../../lang/en.json'
import App from '../../App.vue'
import { createMemoryHistory } from 'vue-router'
import { createAppRouter } from '../../router'

let wrapper: VueWrapper | undefined
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status })
const movie: CollectionItem = {
  id: 1,
  name: 'Movie',
  mediaType: 1,
  mediaFormat: 2,
  info: null,
  versions: [
    { id: 0, mediaFormat: 2, info: null },
    { id: 7, mediaFormat: 3, info: null },
  ],
}
const book: CollectionItem = { id: 2, name: 'E-book', mediaType: 6, mediaFormat: 13, info: null }
const game: CollectionItem = {
  id: 3,
  name: 'Physical game',
  mediaType: 3,
  mediaFormat: null,
  platform: 18,
  isPhysical: true,
  info: null,
}
const digital: CollectionItem = { ...game, id: 4, name: 'Digital game', isPhysical: false }
const options = (locale: string) => ({
  plugins: [createI18n({ legacy: false, locale, messages: { fi, en } })],
  stubs: { transition: false, 'transition-group': false },
})
beforeEach(() => {
  useLoanList().open.value = false
  useLoanList().selectedItemId.value = null
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  )
})
afterEach(() => {
  wrapper?.unmount()
  useLoanList().open.value = false
  useSnackbar().dismiss()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

async function chooseLoanItem(dialog: DOMWrapper<Element>, id: number, search = '') {
  const input = dialog.get('input[name="LoanItem"]')
  ;(input.element as HTMLInputElement).focus()
  await input.trigger('click')
  await flushPromises()
  if (search) {
    await input.setValue(search)
    await flushPromises()
  }
  await new DOMWrapper(document.body).get(`[role="option"][data-value="${id}"]`).trigger('click')
  await flushPromises()
}

it.each(['fi', 'en'])(
  'lends only available physical versions and marks a copy returned in %s',
  async (locale) => {
    let loans: LoanEntry[] = []
    const request = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/collection') return json([movie, book, game, digital])
      if (url === '/api/loans' && init?.method === 'POST') {
        const body = JSON.parse(init.body as string)
        loans = [
          {
            id: 1,
            collectionItemId: body.collectionItemId,
            versionId: body.versionId,
            borrower: body.borrower,
            createdAt: '2026-12-10T12:00:00Z',
          },
        ]
        return json(loans[0], 201)
      }
      if (url === '/api/loans/1/return') {
        loans = []
        return new Response(null, { status: 204 })
      }
      return json(loans)
    })
    vi.stubGlobal('fetch', request)
    wrapper = mount(LoanListDialog, { attachTo: document.body, global: options(locale) })
    await wrapper.get('.loans-link').trigger('click')
    await flushPromises()
    const dialog = new DOMWrapper(document.querySelector('.loans-dialog')!)
    expect(dialog.find('input[name="LoanSearch"]').exists()).toBe(false)
    expect(dialog.find('select[name="LoanItem"]').exists()).toBe(false)
    const itemInput = dialog.get('input[name="LoanItem"]')
    ;(itemInput.element as HTMLInputElement).focus()
    await itemInput.trigger('click')
    await flushPromises()
    const list = new DOMWrapper(document.querySelector('[role="listbox"]')!)
    expect(list.text()).toContain('Movie')
    expect(list.text()).toContain('Physical game')
    expect(list.text()).not.toContain('E-book')
    expect(list.text()).not.toContain('Digital game')
    await itemInput.setValue('mov')
    await flushPromises()
    expect(new DOMWrapper(document.body).findAll('[role="option"]')).toHaveLength(1)
    expect(new DOMWrapper(document.body).get('[role="option"]').text()).toContain('Movie')
    await chooseLoanItem(dialog, 1, 'mov')
    await dialog.get('select[name="LoanVersion"]').setValue('7')
    expect(dialog.get('button[type="submit"]').element).toHaveProperty('disabled', true)
    await dialog.get('input[name="LoanBorrower"]').setValue('  Borrower Name  ')
    await dialog.get('form').trigger('submit')
    await vi.waitFor(() => expect(dialog.get('tbody').text()).toContain('Borrower Name'))
    const created = request.mock.calls.find(
      ([url, init]) => url === '/api/loans' && init?.method === 'POST',
    )!
    expect(JSON.parse(created[1]!.body as string)).toEqual({
      collectionItemId: 1,
      versionId: 7,
      borrower: 'Borrower Name',
    })
    expect(dialog.get('time').attributes('datetime')).toBe('2026-12-10T12:00:00Z')
    expect(dialog.find('select[name="LoanVersion"]').exists()).toBe(false)
    await dialog.get('tbody button').trigger('click')
    await vi.waitFor(() =>
      expect(dialog.get('tbody').text()).toContain((locale === 'fi' ? fi : en).loans.empty),
    )
    expect(useLoanList().open.value).toBe(true)
    expect(dialog.get('select[name="LoanVersion"]').findAll('option')).toHaveLength(2)
    await itemInput.setValue('Not in the collection')
    await flushPromises()
    await dialog.get('input[name="LoanBorrower"]').setValue('Friend')
    expect(dialog.find('select[name="LoanVersion"]').exists()).toBe(false)
    expect(dialog.get('button[type="submit"]').element).toHaveProperty('disabled', true)
    expect(new DOMWrapper(document.body).findAll('[role="option"]')).toHaveLength(0)
    expect(new DOMWrapper(document.body).get('.loan-item-empty').text()).toBe(
      (locale === 'fi' ? fi : en).loans.noAvailable,
    )
  },
)

it.each([game, { ...movie, versions: undefined }])(
  'automatically lends the only physical version of $name without a format selector',
  async (item) => {
    const request = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/collection') return json([item])
      if (url === '/api/loans' && init?.method === 'POST') return json({ id: 1 }, 201)
      return json([])
    })
    vi.stubGlobal('fetch', request)
    wrapper = mount(LoanListDialog, { attachTo: document.body, global: options('fi') })
    await wrapper.get('.loans-link').trigger('click')
    await flushPromises()
    const dialog = new DOMWrapper(document.querySelector('.loans-dialog')!)
    await chooseLoanItem(dialog, item.id)
    expect(dialog.find('select[name="LoanVersion"]').exists()).toBe(false)
    await dialog.get('input[name="LoanBorrower"]').setValue('Friend')
    await dialog.get('form').trigger('submit')
    await flushPromises()
    const saved = request.mock.calls.find(
      ([url, init]) => url === '/api/loans' && init?.method === 'POST',
    )!
    expect(JSON.parse(saved[1]!.body as string)).toEqual({
      collectionItemId: item.id,
      versionId: 0,
      borrower: 'Friend',
    })
  },
)

it('marks a lent title with the hand icon and opens the shared loan list', async () => {
  const loan = {
    id: 1,
    collectionItemId: movie.id,
    versionId: 0,
    borrower: 'Borrower',
    createdAt: '2026-12-10T12:00:00Z',
  }
  const lent = { ...movie, loans: [loan] }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => json(url === '/api/collection' ? [lent] : [loan])),
  )
  wrapper = mount(
    {
      components: { CollectionTable, LoanListDialog },
      data: () => ({ items: [lent, book] }),
      template:
        '<LoanListDialog/><CollectionTable :items="items" category="all" :loading="false" :error="false"/>',
    },
    { attachTo: document.body, global: options('fi') },
  )
  const hand = wrapper.get('tr[data-item-id="1"] .collection-loan-button')
  expect(hand.find('svg').exists()).toBe(true)
  expect(hand.attributes('aria-label')).toBe('Nimike on lainassa -- Borrower')
  await hand.element.closest('.toolbar-tooltip')!.dispatchEvent(new MouseEvent('mouseenter'))
  await flushPromises()
  expect(new DOMWrapper(document.body).get('[role="tooltip"]').text()).toBe(
    'Nimike on lainassa -- Borrower',
  )
  expect(wrapper.find('tr[data-item-id="2"] .collection-loan-button').exists()).toBe(false)
  await hand.trigger('click')
  await flushPromises()
  expect(useLoanList().selectedItemId.value).toBe(1)
  const dialog = new DOMWrapper(document.querySelector('.loans-dialog')!)
  expect(dialog.get('tbody').text()).toContain('Borrower')
  expect(dialog.find('.loan-highlight').exists()).toBe(true)
})

it('reports a failed load without allowing a loan to be submitted', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({}, 503)))
  wrapper = mount(LoanListDialog, { attachTo: document.body, global: options('fi') })
  await wrapper.get('.loans-link').trigger('click')
  await flushPromises()
  const dialog = new DOMWrapper(document.querySelector('.loans-dialog')!)
  expect(dialog.get('[role="alert"]').text()).toBe(fi.loans.loadError)
  expect(dialog.get('fieldset').element).toHaveProperty('disabled', true)
})

it('refreshes the main table hand icon after lending and returning without reloading the page', async () => {
  let active: LoanEntry[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/collection') return json([{ ...movie, loans: active }])
      if (url === '/api/loans' && init?.method === 'POST') {
        active = [
          {
            id: 1,
            collectionItemId: movie.id,
            versionId: 0,
            borrower: 'Friend',
            createdAt: '2026-12-10T12:00:00Z',
          },
        ]
        return json(active[0], 201)
      }
      if (url === '/api/loans/1/return') {
        active = []
        return new Response(null, { status: 204 })
      }
      return json(url === '/api/loans' ? active : [])
    }),
  )
  const router = createAppRouter(createMemoryHistory())
  await router.push('/collection/all')
  await router.isReady()
  const config = options('fi')
  wrapper = mount(App, {
    attachTo: document.body,
    global: { ...config, plugins: [...config.plugins, router] },
  })
  await flushPromises()
  expect(wrapper.find('.collection-loan-button').exists()).toBe(false)
  await wrapper.get('.loans-link').trigger('click')
  await flushPromises()
  const dialog = new DOMWrapper(document.querySelector('.loans-dialog')!)
  await chooseLoanItem(dialog, 1)
  await dialog.get('input[name="LoanBorrower"]').setValue('Friend')
  await dialog.get('form').trigger('submit')
  await vi.waitFor(() => expect(wrapper!.find('.collection-loan-button').exists()).toBe(true))
  await vi.waitFor(() => expect(dialog.find('tbody button').exists()).toBe(true))
  await dialog.get('tbody button').trigger('click')
  await vi.waitFor(() => expect(wrapper!.find('.collection-loan-button').exists()).toBe(false))
  expect(useLoanList().open.value).toBe(true)
})

it('recognizes physical music and books while excluding digital formats', () => {
  for (const [mediaType, mediaFormat, expected] of [
    [5, 7, 1],
    [5, 8, 1],
    [5, 10, 0],
    [6, 11, 1],
    [6, 12, 1],
    [6, 13, 0],
    [6, 14, 0],
    [4, 99, 1],
  ])
    expect(
      physicalVersions({
        ...movie,
        versions: undefined,
        mediaType: mediaType!,
        mediaFormat: mediaFormat!,
      }),
    ).toHaveLength(expected!)
})
