<script setup lang="ts">
import { apiRequest } from '../demo/transport'
import { Dialog } from '@ark-ui/vue/dialog'
import { nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import ToolbarIcon from './ToolbarIcon.vue'
import { snackbarElements, useSnackbar } from '../composables/useSnackbar'
import { undoVersionHistoryDeleteAction } from '../composables/useUndoVersionHistoryDelete'

const props = defineProps<{ entry: { id: number; versionNumber: string }; disabled?: boolean }>()
const emit = defineEmits<{ deleted: [id: number]; busy: [value: boolean] }>()
const { t } = useI18n({ useScope: 'global' })
const { show, dismissMessage } = useSnackbar()
const open = ref(false)
const deleting = ref(false)
const transitioning = ref(false)
const error = ref('')
const trigger = ref<{ $el: HTMLButtonElement } | null>(null)
let deleted: { id: number; version: string; undoToken?: string } | undefined
watch(open, (value) => {
  if (value) emit('busy', true)
})

function finishClose() {
  transitioning.value = false
  emit('busy', false)
  nextTick(() => trigger.value?.$el.focus({ preventScroll: true }))
  if (!deleted) return
  show(
    'versionHistory.deleted',
    'error',
    { version: deleted.version },
    undefined,
    deleted.undoToken
      ? undoVersionHistoryDeleteAction(deleted.id, deleted.undoToken, deleted.version)
      : undefined,
  )
  const id = deleted.id
  deleted = undefined
  emit('deleted', id)
}

async function remove() {
  if (deleting.value || deleted) return
  deleting.value = true
  dismissMessage(error.value)
  error.value = ''
  const target = { id: props.entry.id, version: props.entry.versionNumber }
  try {
    const response = await apiRequest(`/api/version-history/${target.id}?undo=true`, {
      method: 'DELETE',
    })
    if (!response.ok) {
      error.value =
        response.status === 404 ? 'versionHistory.notFound' : 'versionHistory.deleteError'
      show(error.value, 'error')
      return
    }
    const result = response.status === 204 ? null : await response.json()
    deleted = {
      ...target,
      undoToken: typeof result?.undoToken === 'string' ? result.undoToken : undefined,
    }
    open.value = false
  } catch {
    error.value = 'versionHistory.deleteError'
    show(error.value, 'error')
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <Dialog.Root
    v-model:open="open"
    :persistent-elements="snackbarElements()"
    :close-on-escape="!deleting"
    :close-on-interact-outside="!deleting"
    role="alertdialog"
    lazy-mount
  >
    <Dialog.Trigger
      ref="trigger"
      type="button"
      class="collection-icon-button collection-delete-button version-history-delete"
      :aria-label="t('versionHistory.deleteEntry', { version: entry.versionNumber })"
      :title="t('versionHistory.deleteEntry', { version: entry.versionNumber })"
      :disabled="disabled || deleting || transitioning"
      @click="error = ''"
    >
      <ToolbarIcon name="trash" />
    </Dialog.Trigger>
    <Teleport to="body">
      <Transition
        name="item-modal"
        @before-enter="transitioning = true"
        @after-enter="transitioning = false"
        @enter-cancelled="transitioning = false"
        @before-leave="transitioning = true"
        @after-leave="finishClose"
        @leave-cancelled="transitioning = false"
      >
        <div v-show="open" class="item-dialog-layer" :inert="!open" :aria-hidden="!open">
          <Dialog.Backdrop class="item-dialog-backdrop" :hidden="false" />
          <Dialog.Positioner class="item-dialog-positioner">
            <Dialog.Content class="item-dialog" :hidden="false" :aria-busy="deleting">
              <Dialog.Title class="item-dialog-title">{{
                t('versionHistory.deleteTitle')
              }}</Dialog.Title>
              <Dialog.Description class="item-dialog-description">{{
                t('versionHistory.deleteConfirmation', { version: entry.versionNumber })
              }}</Dialog.Description>
              <p v-if="error" class="item-form-error" role="alert">{{ t(error) }}</p>
              <div class="item-dialog-actions">
                <Dialog.CloseTrigger
                  type="button"
                  class="item-dialog-cancel"
                  :disabled="deleting"
                  >{{ t('collection.cancel') }}</Dialog.CloseTrigger
                >
                <button
                  type="button"
                  class="collection-delete-confirm version-history-delete-confirm"
                  :disabled="deleting"
                  @click="remove"
                >
                  {{ t(deleting ? 'collection.deleting' : 'collection.delete') }}
                </button>
              </div>
            </Dialog.Content>
          </Dialog.Positioner>
        </div>
      </Transition>
    </Teleport>
  </Dialog.Root>
</template>
