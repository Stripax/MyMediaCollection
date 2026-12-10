import { apiRequest } from '../demo/transport'
import { useSnackbar, type SnackbarAction } from './useSnackbar'
import { useVersionHistoryRefresh } from './useVersionHistoryRefresh'

export function undoVersionHistoryDeleteAction(
  id: number,
  token: string,
  version: string,
): SnackbarAction {
  const { show } = useSnackbar()
  const path = `/api/version-history/${id}`
  const options = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  }
  return {
    labelKey: 'snackbar.undo',
    async run() {
      try {
        const response = await apiRequest(`${path}/undo-delete`, options)
        if (!response.ok) {
          show(
            response.status === 409
              ? 'versionHistory.undoDeleteConflict'
              : 'versionHistory.undoDeleteError',
            'error',
            { version },
          )
          return false
        }
        useVersionHistoryRefresh().refresh()
        show('versionHistory.deleteUndone', 'success', { version })
      } catch {
        show('versionHistory.undoDeleteError', 'error', { version })
        return false
      }
    },
    async onDismiss() {
      await apiRequest(`${path}/finalize-delete`, options)
    },
  }
}
