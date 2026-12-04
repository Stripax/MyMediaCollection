import { apiRequest } from '../demo/transport'
import { useSnackbar, type SnackbarAction } from './useSnackbar'
import { useCollectionRefresh } from './useCollectionRefresh'

export function undoDeleteAction(
  id: number,
  token: string,
  name: string,
  version?: string,
): SnackbarAction {
  const { show } = useSnackbar()
  const body = JSON.stringify({ token })
  const headers = { 'Content-Type': 'application/json' }
  const path = `/api/collection/${id}${version === undefined ? '' : '/versions'}`
  const params: Record<string, string> = version === undefined ? { name } : { name, version }
  return {
    labelKey: 'snackbar.undo',
    async run() {
      const response = await apiRequest(`${path}/undo-delete`, {
        method: 'POST',
        headers,
        body,
      })
      if (!response.ok) {
        show(
          version !== undefined
            ? response.status === 409
              ? 'versionDelete.undoConflict'
              : 'versionDelete.undoError'
            : response.status === 409
              ? 'collection.undoDeleteConflict'
              : 'collection.undoDeleteError',
          'error',
          params,
        )
        return false
      }
      useCollectionRefresh().refresh()
      show(
        version === undefined ? 'collection.deleteUndone' : 'versionDelete.undone',
        'success',
        params,
        id,
      )
    },
    async onDismiss() {
      await apiRequest(`${path}/finalize-delete`, { method: 'POST', headers, body })
    },
  }
}
