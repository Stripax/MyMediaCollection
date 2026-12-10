import { computed, readonly, shallowRef } from 'vue'

export type SnackbarType = 'success' | 'error' | 'info' | 'warning'
export const snackbarDuration = 4000
export const snackbarVisibleLimit = 3

export interface SnackbarAction {
  labelKey: string
  run: () => Promise<boolean | void>
  onDismiss?: () => Promise<void>
}

interface SnackbarNotice {
  id: number
  messageKey: string
  type: SnackbarType
  params: Record<string, string | number>
  itemId?: number
  action?: SnackbarAction
  actionBusy?: boolean
}

const notices = shallowRef<SnackbarNotice[]>([])
const notice = computed(() => notices.value[notices.value.length - 1] ?? null)
let nextId = 0

// Keep notifications interactive without dismissing an open Ark UI dialog.
export function snackbarElements() {
  const region = document.querySelector<HTMLElement>('[data-snackbar-region]')
  return region ? [() => region] : []
}

export function useSnackbar() {
  function show(
    messageKey: string,
    type: SnackbarType = 'info',
    params: SnackbarNotice['params'] = {},
    itemId?: number,
    action?: SnackbarAction,
  ) {
    notices.value = [
      ...notices.value,
      {
        id: ++nextId,
        messageKey,
        type,
        params: { ...params },
        itemId,
        ...(action ? { action } : {}),
      },
    ]
  }

  function disableItemLinks(itemId: number) {
    notices.value = notices.value.map((message) =>
      message.itemId === itemId ? { ...message, itemId: undefined } : message,
    )
  }

  function dismiss(id?: number) {
    for (const message of notices.value.filter(
      (message) => id === undefined || message.id === id,
    )) {
      if (!message.actionBusy)
        void message.action?.onDismiss?.().catch(() => {
          // The API also cleans abandoned deletions after the retention window.
        })
    }
    notices.value = id === undefined ? [] : notices.value.filter((message) => message.id !== id)
  }

  async function performAction(id: number) {
    const message = notices.value.find((message) => message.id === id)
    if (!message?.action || message.actionBusy) return
    notices.value = notices.value.map((entry) =>
      entry.id === id ? { ...entry, actionBusy: true } : entry,
    )
    try {
      if ((await message.action.run()) !== false) dismiss(id)
    } catch {
      show('snackbar.actionError', 'error')
    } finally {
      notices.value = notices.value.map((entry) =>
        entry.id === id ? { ...entry, actionBusy: false } : entry,
      )
    }
  }

  function dismissMessage(messageKey: string) {
    for (const message of notices.value.filter((message) => message.messageKey === messageKey))
      dismiss(message.id)
  }

  return {
    notice: readonly(notice),
    notices: readonly(notices),
    show,
    dismiss,
    dismissMessage,
    disableItemLinks,
    performAction,
  }
}
