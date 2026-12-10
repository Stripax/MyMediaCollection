import { afterEach, describe, expect, it, vi } from 'vitest'
import { DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import VersionHistoryDialog from '../VersionHistoryDialog.vue'
import { useSnackbar } from '../../composables/useSnackbar'
import { undoVersionHistoryDeleteAction } from '../../composables/useUndoVersionHistoryDelete'
import fi from '../../lang/fi.json'
import en from '../../lang/en.json'

const first = {
  id: 1,
  versionNumber: '1.0.0',
  description: 'First release\n<b>Plain text</b>',
  createdAt: '2026-11-01T12:00:00Z',
  userId: null,
}
const latest = { ...first, id: 2, versionNumber: '1.1.0', description: 'New features' }
let wrapper: VueWrapper | undefined
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status })

async function setup(locale = 'fi') {
  wrapper = mount(VersionHistoryDialog, {
    attachTo: document.body,
    global: {
      plugins: [createI18n({ legacy: false, locale, messages: { fi, en } })],
      stubs: { transition: false },
    },
  })
  await flushPromises()
  return wrapper
}
async function openDialog() {
  await wrapper!.get('.version-history-link').trigger('click')
  await flushPromises()
  return new DOMWrapper(document.querySelector<HTMLElement>('[role="dialog"]')!)
}
afterEach(() => {
  wrapper?.unmount()
  document.body.innerHTML = ''
  useSnackbar().dismiss()
  vi.unstubAllGlobals()
})

describe('Version history', () => {
  it.each(['fi', 'en'])(
    'undoes deletion, restores history/header and preserves a draft in %s',
    async (locale) => {
      let history = [latest, first]
      const token = 'A'.repeat(64)
      const request = vi.fn(async (url: string, options?: RequestInit) => {
        if (options?.method === 'DELETE') {
          history = [first]
          return json({ undoToken: token })
        }
        if (url.endsWith('/undo-delete')) {
          history = [latest, first]
          return json(latest)
        }
        if (url.endsWith('/finalize-delete')) return new Response(null, { status: 204 })
        return json(history)
      })
      vi.stubGlobal('fetch', request)
      const app = await setup(locale)
      const dialog = await openDialog()
      await dialog.get('input').setValue('2.0.0')
      await dialog.get('textarea').setValue('Keep this draft')
      await dialog.get('.version-history-delete').trigger('click')
      await flushPromises()
      const confirmation = new DOMWrapper(
        document.querySelector<HTMLElement>('[role="alertdialog"]')!,
      )
      await confirmation.get('.version-history-delete-confirm').trigger('click')
      await vi.waitFor(() => expect(app.get('.version-history-link').text()).toBe('1.0.0'))
      const snackbar = useSnackbar()
      const deletion = snackbar.notice.value!
      expect(deletion).toMatchObject({
        messageKey: 'versionHistory.deleted',
        type: 'error',
        params: { version: latest.versionNumber },
      })
      expect(deletion.action?.labelKey).toBe('snackbar.undo')
      if (locale === 'en') {
        await dialog.get('.item-dialog-cancel').trigger('click')
        await flushPromises()
        expect(dialog.attributes('data-state')).toBe('closed')
      }
      await snackbar.performAction(deletion.id)
      await flushPromises()
      expect(request).toHaveBeenCalledWith(`/api/version-history/${latest.id}/undo-delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      })
      expect(app.get('.version-history-link').text()).toBe('1.1.0')
      expect(
        dialog.findAll('.version-history-entry-heading h4').map((entry) => entry.text()),
      ).toEqual(['1.1.0', '1.0.0'])
      expect((dialog.get('input').element as HTMLInputElement).value).toBe('2.0.0')
      expect((dialog.get('textarea').element as HTMLTextAreaElement).value).toBe('Keep this draft')
      expect(snackbar.notice.value).toMatchObject({
        messageKey: 'versionHistory.deleteUndone',
        type: 'success',
        params: { version: latest.versionNumber },
      })
      expect(snackbar.notices.value.some((notice) => notice.id === deletion.id)).toBe(false)
      expect(request.mock.calls.some(([url]) => url.endsWith('/finalize-delete'))).toBe(false)
    },
  )

  it.each([404, 409, 'network'] as const)(
    'keeps Undo available after a failed restore (%s)',
    async (status) => {
      const request = vi.fn(async () => {
        if (status === 'network') throw new Error('Offline')
        return json({}, status)
      })
      vi.stubGlobal('fetch', request)
      const snackbar = useSnackbar()
      snackbar.show(
        'versionHistory.deleted',
        'error',
        { version: '0.6.2' },
        undefined,
        undoVersionHistoryDeleteAction(2, 'A'.repeat(64), '0.6.2'),
      )
      const deletion = snackbar.notice.value!
      await snackbar.performAction(deletion.id)
      expect(snackbar.notices.value.find((notice) => notice.id === deletion.id)?.actionBusy).toBe(
        false,
      )
      expect(snackbar.notice.value?.messageKey).toBe(
        status === 409 ? 'versionHistory.undoDeleteConflict' : 'versionHistory.undoDeleteError',
      )
      expect(snackbar.notice.value?.type).toBe('error')
    },
  )

  it('finalizes a pending version-history deletion when its notification is dismissed', async () => {
    const request = vi.fn(async () => new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', request)
    const snackbar = useSnackbar()
    const token = 'A'.repeat(64)
    snackbar.show(
      'versionHistory.deleted',
      'error',
      { version: '0.6.2' },
      undefined,
      undoVersionHistoryDeleteAction(2, token, '0.6.2'),
    )
    snackbar.dismiss(snackbar.notice.value!.id)
    await flushPromises()
    expect(request).toHaveBeenCalledWith('/api/version-history/2/finalize-delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    })
  })

  it('updates the suggestion from refreshed history when the version field is untouched', async () => {
    let loads = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => json([{ ...latest, versionNumber: ++loads === 1 ? '0.6.2' : '0.6.9' }])),
    )
    await setup()
    const dialog = await openDialog()
    expect((dialog.get('input').element as HTMLInputElement).value).toBe('0.6.10')
    expect(dialog.get('.version-history-save').attributes('disabled')).toBeDefined()
  })

  it.each(['1.0.0', ''])(
    'preserves a manually changed version field while history reloads: %s',
    async (custom) => {
      let completeLoad: ((value: Response) => void) | undefined
      const pending = new Promise<Response>((resolve) => {
        completeLoad = resolve
      })
      let loads = 0
      vi.stubGlobal(
        'fetch',
        vi.fn(async () =>
          ++loads === 1 ? json([{ ...latest, versionNumber: '0.6.2' }]) : pending,
        ),
      )
      await setup()
      const dialog = await openDialog()
      expect((dialog.get('input').element as HTMLInputElement).value).toBe('0.6.3')
      await dialog.get('input').setValue(custom)
      await dialog.get('textarea').setValue('My draft')
      completeLoad!(json([{ ...latest, versionNumber: '0.6.9' }]))
      await flushPromises()
      expect((dialog.get('input').element as HTMLInputElement).value).toBe(custom)
      expect((dialog.get('textarea').element as HTMLTextAreaElement).value).toBe('My draft')
      expect(dialog.get('.version-history-save').attributes('disabled') !== undefined).toBe(!custom)
    },
  )

  it.each(['fi', 'en'])(
    'rejects older/equivalent versions and permits numeric increments and revisions in %s',
    async (locale) => {
      const request = vi.fn(async () => json([{ ...latest, versionNumber: '0.6.2' }]))
      vi.stubGlobal('fetch', request)
      await setup(locale)
      const dialog = await openDialog()
      expect((dialog.get('input').element as HTMLInputElement).value).toBe('0.6.3')
      await dialog.get('textarea').setValue('Keep my draft')
      const labels = (locale === 'fi' ? fi : en).versionHistory
      for (const [number, message] of [
        ['0.5.2', labels.notNewer],
        ['0.6.1', labels.notNewer],
        ['0.6.2', labels.duplicate],
        ['0.6.2.0', labels.duplicate],
        ['0.06.02', labels.duplicate],
        ['0.6.x', labels.invalidNumber],
      ]) {
        await dialog.get('input').setValue(number)
        expect(dialog.get('.version-history-save').attributes('disabled')).toBeDefined()
        expect(dialog.get('.item-form-error').text()).toBe(message)
        await dialog.get('form').trigger('submit')
      }
      expect(request).toHaveBeenCalledTimes(2)
      for (const number of ['0.6.3', '0.6.11', '0.6.2.1', '0.7.0']) {
        await dialog.get('input').setValue(number)
        expect(dialog.get('.version-history-save').attributes('disabled')).toBeUndefined()
        expect(dialog.find('.item-form-error').exists()).toBe(false)
      }
      expect((dialog.get('textarea').element as HTMLTextAreaElement).value).toBe('Keep my draft')
    },
  )

  it('handles a newer version saved by another client without losing the draft', async () => {
    const request = vi.fn(async (_url: string, options?: RequestInit) =>
      options?.method === 'POST'
        ? json({ code: 'version_not_newer', currentVersion: '1.3.0' }, 409)
        : json([latest, first]),
    )
    vi.stubGlobal('fetch', request)
    await setup()
    const dialog = await openDialog()
    await dialog.get('input').setValue('1.2.0')
    await dialog.get('textarea').setValue('Keep my draft')
    await dialog.get('form').trigger('submit')
    await flushPromises()
    expect(dialog.get('.item-form-error').text()).toBe(fi.versionHistory.notNewer)
    expect((dialog.get('textarea').element as HTMLTextAreaElement).value).toBe('Keep my draft')
    expect(dialog.attributes('data-state')).toBe('open')
  })

  it.each(['fi', 'en'])(
    'shows latest version, separated history and requires both nonempty fields in %s',
    async (locale) => {
      const request = vi.fn(async () => json([latest, first]))
      vi.stubGlobal('fetch', request)
      const app = await setup(locale)
      const labels = locale === 'fi' ? fi : en
      expect(app.get('.version-history-link').text()).toBe('1.1.0')
      const dialog = await openDialog()
      expect(dialog.get('.item-dialog-title').text()).toBe(labels.versionHistory.title)
      expect(dialog.get('.version-history-save').text()).toBe(labels.versionHistory.save)
      expect(
        dialog.findAll('.version-history-entry-heading h4').map((entry) => entry.text()),
      ).toEqual(['1.1.0', '1.0.0'])
      expect(dialog.findAll('.version-history-list hr')).toHaveLength(1)
      expect(dialog.find('.version-history-list b').exists()).toBe(false)
      expect(dialog.findAll('.version-history-description')[1]!.text()).toContain(
        '<b>Plain text</b>',
      )
      const save = dialog.get('.version-history-save')
      expect(save.attributes('disabled')).toBeDefined()
      await dialog.get('input[name="VersionNumber"]').setValue('1.2.0')
      expect(save.attributes('disabled')).toBeDefined()
      await dialog.get('textarea').setValue('   ')
      expect(save.attributes('disabled')).toBeDefined()
      await dialog.get('textarea').setValue('Changes')
      expect(save.attributes('disabled')).toBeUndefined()
      await dialog.get('.item-dialog-cancel').trigger('click')
      await vi.waitFor(() => expect(dialog.attributes('data-state')).toBe('closed'))
      expect(request).toHaveBeenCalledTimes(2)
      expect(request).toHaveBeenLastCalledWith('/api/version-history', {
        signal: expect.anything(),
      })
    },
  )

  it('saves trimmed fields, updates the displayed version immediately and retains the history on reopen', async () => {
    let history = [latest, first]
    const saved = {
      ...latest,
      id: 3,
      versionNumber: '1.2.0',
      description: 'New release\nSecond line',
    }
    const request = vi.fn(async (_url: string, options?: RequestInit) => {
      if (options?.method === 'POST') {
        history = [saved, ...history]
        return json(saved, 201)
      }
      return json(history)
    })
    vi.stubGlobal('fetch', request)
    const app = await setup()
    const dialog = await openDialog()
    await dialog.get('input').setValue(' 1.2.0 ')
    await dialog.get('textarea').setValue(' New release\nSecond line ')
    await dialog.get('form').trigger('submit')
    await vi.waitFor(() =>
      expect(useSnackbar().notice.value?.messageKey).toBe('versionHistory.saved'),
    )
    expect(app.get('.version-history-link').text()).toBe('1.2.0')
    expect(request).toHaveBeenLastCalledWith('/api/version-history', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ versionNumber: '1.2.0', description: 'New release\nSecond line' }),
    })
    await vi.waitFor(() =>
      expect(app.get('.version-history-link').attributes('disabled')).toBeUndefined(),
    )
    const reopened = await openDialog()
    expect(
      reopened.findAll('.version-history-entry-heading h4').map((entry) => entry.text()),
    ).toEqual(['1.2.0', '1.1.0', '1.0.0'])
    expect((reopened.get('input').element as HTMLInputElement).value).toBe('1.2.1')
    expect((reopened.get('textarea').element as HTMLTextAreaElement).value).toBe('')
  })

  it('retains the form and current version on duplicate or failed saves', async () => {
    const request = vi.fn(async (_url: string, options?: RequestInit) =>
      options?.method === 'POST' ? json({ code: 'version_exists' }, 409) : json([latest, first]),
    )
    vi.stubGlobal('fetch', request)
    const app = await setup()
    const dialog = await openDialog()
    await dialog.get('input').setValue('1.2.0')
    await dialog.get('textarea').setValue('Keep this draft')
    await dialog.get('form').trigger('submit')
    await vi.waitFor(() =>
      expect(dialog.get('.item-form-error').text()).toBe(fi.versionHistory.duplicate),
    )
    expect(dialog.attributes('data-state')).toBe('open')
    expect(app.get('.version-history-link').text()).toBe('1.1.0')
    expect((dialog.get('textarea').element as HTMLTextAreaElement).value).toBe('Keep this draft')
    request.mockImplementation(async () => {
      throw new Error('Offline')
    })
    await dialog.get('form').trigger('submit')
    await vi.waitFor(() =>
      expect(dialog.get('.item-form-error').text()).toBe(fi.versionHistory.saveError),
    )
    expect((dialog.get('textarea').element as HTMLTextAreaElement).value).toBe('Keep this draft')
  })

  it('prefills an existing entry and cancels editing without changing history', async () => {
    const request = vi.fn(async () => json([latest, first]))
    vi.stubGlobal('fetch', request)
    await setup()
    const dialog = await openDialog()
    await dialog.findAll('.version-history-edit')[1]!.trigger('click')
    expect((dialog.get('input').element as HTMLInputElement).value).toBe(first.versionNumber)
    expect((dialog.get('textarea').element as HTMLTextAreaElement).value).toBe(first.description)
    expect(dialog.get('.version-history-save').text()).toBe(fi.itemForm.saveChanges)
    await dialog.get('input').setValue('Unsaved version')
    await dialog.get('.version-history-cancel-edit').trigger('click')
    expect((dialog.get('input').element as HTMLInputElement).value).toBe('1.1.1')
    expect(dialog.find('.version-history-editing').exists()).toBe(false)
    expect(dialog.get('.version-history-save').text()).toBe(fi.versionHistory.save)
    expect(dialog.get('.version-history-save').attributes('disabled')).toBeDefined()
    expect(request).toHaveBeenCalledTimes(2)
    expect(
      dialog.findAll('.version-history-entry-heading h4').map((entry) => entry.text()),
    ).toEqual(['1.1.0', '1.0.0'])
  })

  it.each([0, 1])('updates entry %s without moving older corrections to the top', async (index) => {
    const initial = [latest, first]
    const entry = initial[index]!
    const updated = { ...entry, versionNumber: '1.0.1', description: 'Corrected changes' }
    const request = vi.fn(async (_url: string, options?: RequestInit) =>
      options?.method === 'PUT' ? json(updated) : json(initial),
    )
    vi.stubGlobal('fetch', request)
    const app = await setup('en')
    const dialog = await openDialog()
    await dialog.findAll('.version-history-edit')[index]!.trigger('click')
    await dialog.get('input').setValue(' 1.0.1 ')
    await dialog.get('textarea').setValue(' Corrected changes ')
    await dialog.get('form').trigger('submit')
    await vi.waitFor(() =>
      expect(useSnackbar().notice.value?.messageKey).toBe('versionHistory.updated'),
    )
    expect(request).toHaveBeenLastCalledWith(`/api/version-history/${entry.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ versionNumber: '1.0.1', description: 'Corrected changes' }),
    })
    expect(app.get('.version-history-link').text()).toBe(
      index === 0 ? '1.0.1' : latest.versionNumber,
    )
    expect(dialog.findAll('.version-history-entry-heading h4').map((node) => node.text())).toEqual(
      initial.map((previous, entryIndex) =>
        entryIndex === index ? updated.versionNumber : previous.versionNumber,
      ),
    )
  })

  it.each([409, 404])('retains the edit draft when an update fails with %s', async (status) => {
    const request = vi.fn(async (_url: string, options?: RequestInit) =>
      options?.method === 'PUT' ? json({}, status) : json([latest, first]),
    )
    vi.stubGlobal('fetch', request)
    await setup()
    const dialog = await openDialog()
    await dialog.get('.version-history-edit').trigger('click')
    await dialog.get('input').setValue('1.0.0')
    await dialog.get('textarea').setValue('Keep my edit')
    await dialog.get('form').trigger('submit')
    await vi.waitFor(() =>
      expect(dialog.get('.item-form-error').text()).toBe(
        status === 409 ? fi.versionHistory.duplicate : fi.versionHistory.notFound,
      ),
    )
    expect(dialog.attributes('data-state')).toBe('open')
    expect(dialog.find('.version-history-editing').exists()).toBe(true)
    expect((dialog.get('textarea').element as HTMLTextAreaElement).value).toBe('Keep my edit')
  })

  it.each(['fi', 'en'])(
    'requires deletion confirmation and keeps the editor draft when cancelled in %s',
    async (locale) => {
      const request = vi.fn(async () => json([latest, first]))
      vi.stubGlobal('fetch', request)
      await setup(locale)
      const dialog = await openDialog()
      await dialog.get('input').setValue('Draft')
      await dialog.get('textarea').setValue('Do not lose this draft')
      await dialog.get('.version-history-delete').trigger('click')
      await vi.waitFor(() => expect(document.querySelector('[role="alertdialog"]')).not.toBeNull())
      const confirmation = new DOMWrapper(
        document.querySelector<HTMLElement>('[role="alertdialog"]')!,
      )
      const labels = locale === 'fi' ? fi : en
      expect(confirmation.text()).toContain(
        labels.versionHistory.deleteConfirmation.replace('{version}', latest.versionNumber),
      )
      expect(request).toHaveBeenCalledTimes(2)
      expect(dialog.get('fieldset').attributes('disabled')).toBeDefined()
      await confirmation.get('.item-dialog-cancel').trigger('click')
      await vi.waitFor(() => expect(dialog.get('fieldset').attributes('disabled')).toBeUndefined())
      expect(dialog.attributes('data-state')).toBe('open')
      expect((dialog.get('textarea').element as HTMLTextAreaElement).value).toBe(
        'Do not lose this draft',
      )
      expect(dialog.findAll('.version-history-list > li')).toHaveLength(2)
    },
  )

  it('updates the latest version on deletion, resets a deleted edit and falls back when history is empty', async () => {
    const request = vi.fn(async (_url: string, options?: RequestInit) =>
      options?.method === 'DELETE' ? new Response(null, { status: 204 }) : json([latest, first]),
    )
    vi.stubGlobal('fetch', request)
    const app = await setup()
    const dialog = await openDialog()
    await dialog.get('.version-history-edit').trigger('click')
    for (const [id, remaining] of [
      [latest.id, first.versionNumber],
      [first.id, fi.versionHistory.title],
    ] as const) {
      await dialog.get('.version-history-delete').trigger('click')
      await vi.waitFor(() => expect(document.querySelector('[role="alertdialog"]')).not.toBeNull())
      const confirmation = new DOMWrapper(
        document.querySelector<HTMLElement>('[role="alertdialog"]')!,
      )
      await confirmation.get('.version-history-delete-confirm').trigger('click')
      await vi.waitFor(() => expect(app.get('.version-history-link').text()).toBe(remaining))
      expect(request).toHaveBeenLastCalledWith(`/api/version-history/${id}?undo=true`, {
        method: 'DELETE',
      })
      expect(dialog.find('.version-history-editing').exists()).toBe(false)
      expect((dialog.get('input').element as HTMLInputElement).value).toBe(
        id === latest.id ? '1.0.1' : '',
      )
    }
    expect(dialog.find('.version-history-list').exists()).toBe(false)
    expect(dialog.text()).toContain(fi.versionHistory.empty)
    expect(useSnackbar().notice.value?.messageKey).toBe('versionHistory.deleted')
  })

  it('retains the entry and confirmation if deletion fails', async () => {
    const request = vi.fn(async (_url: string, options?: RequestInit) =>
      options?.method === 'DELETE' ? json({}, 503) : json([latest, first]),
    )
    vi.stubGlobal('fetch', request)
    await setup()
    const dialog = await openDialog()
    await dialog.get('.version-history-delete').trigger('click')
    await vi.waitFor(() => expect(document.querySelector('[role="alertdialog"]')).not.toBeNull())
    const confirmation = new DOMWrapper(
      document.querySelector<HTMLElement>('[role="alertdialog"]')!,
    )
    await confirmation.get('.version-history-delete-confirm').trigger('click')
    await vi.waitFor(() =>
      expect(confirmation.get('[role="alert"]').text()).toBe(fi.versionHistory.deleteError),
    )
    expect(confirmation.attributes('data-state')).toBe('open')
    expect(dialog.findAll('.version-history-list > li')).toHaveLength(2)
  })

  it('shows an empty fallback and lets users retry a failed history load', async () => {
    const request = vi.fn(async () => json({}, 503))
    vi.stubGlobal('fetch', request)
    const app = await setup('en')
    expect(app.get('.version-history-link').text()).toBe(en.versionHistory.title)
    const dialog = await openDialog()
    expect(dialog.get('[role="alert"]').text()).toBe(en.versionHistory.loadError)
    request.mockImplementation(async () => json([latest, first]))
    await dialog.get('.version-history-section button').trigger('click')
    await flushPromises()
    expect(dialog.find('[role="alert"]').exists()).toBe(false)
    expect(app.get('.version-history-link').text()).toBe('1.1.0')
  })
})
