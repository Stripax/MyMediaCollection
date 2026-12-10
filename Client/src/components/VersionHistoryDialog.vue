<script setup lang="ts">
import { apiRequest } from '../demo/transport'
import { Dialog } from '@ark-ui/vue/dialog'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useVersionHistoryRefresh } from '../composables/useVersionHistoryRefresh'
import {
  compareVersionNumbers,
  validVersionNumber,
  suggestNextVersion,
} from '../models/versionNumbers'
import { useI18n } from 'vue-i18n'
import ToolbarTooltip from './ToolbarTooltip.vue'
import ToolbarIcon from './ToolbarIcon.vue'
import DeleteVersionHistoryEntryDialog from './DeleteVersionHistoryEntryDialog.vue'
import { snackbarElements, useSnackbar } from '../composables/useSnackbar'
import '../style/collection-item-dialog.css'
import '../style/positive-button.css'
import '../style/version-history.css'
import '../style/collection-actions.css'

interface VersionEntry {
  id: number
  versionNumber: string
  description: string
  createdAt: string
  userId: string | null
}
const { t, locale } = useI18n({ useScope: 'global' })
const { show, dismissMessage } = useSnackbar()
const entries = ref<VersionEntry[]>([])
const open = ref(false)
const loading = ref(false)
const loadError = ref(false)
const saving = ref(false)
const error = ref('')
const versionNumber = ref('')
const versionEdited = ref(false)
const description = ref('')
const editingId = ref<number | null>(null)
const editingVersion = ref('')
const deleteDialogOpen = ref(false)
const versionInput = ref<HTMLInputElement | null>(null)
const transitioning = ref(false)
const trigger = ref<{ $el: HTMLButtonElement } | null>(null)
const validationId = useId()
const versionValidation = computed(() => {
  if (editingId.value !== null || !versionNumber.value.trim()) return ''
  if (!validVersionNumber(versionNumber.value)) return 'versionHistory.invalidNumber'
  const versions = entries.value.map((entry) => entry.versionNumber).filter(validVersionNumber)
  if (versions.some((version) => compareVersionNumbers(versionNumber.value, version) === 0))
    return 'versionHistory.duplicate'
  if (versions.some((version) => compareVersionNumbers(versionNumber.value, version) < 0))
    return 'versionHistory.notNewer'
  return ''
})
const canSave = computed(
  () =>
    !!versionNumber.value.trim() &&
    !!description.value.trim() &&
    !versionValidation.value &&
    !loading.value &&
    !loadError.value &&
    !saving.value &&
    !deleteDialogOpen.value,
)
let activeLoad: AbortController | undefined
let disposed = false
let savedVersion: string | undefined
let savedAction = 'versionHistory.saved'

function applySuggestion() {
  if (editingId.value === null && !versionEdited.value)
    versionNumber.value = suggestNextVersion(entries.value.map((entry) => entry.versionNumber))
}

async function load() {
  activeLoad?.abort()
  const request = new AbortController()
  activeLoad = request
  loading.value = true
  loadError.value = false
  try {
    const response = await apiRequest('/api/version-history', { signal: request.signal })
    if (!response.ok) throw new Error('Could not load version history')
    const result: VersionEntry[] = await response.json()
    if (
      !Array.isArray(result) ||
      result.some(
        (entry) => typeof entry.versionNumber !== 'string' || typeof entry.description !== 'string',
      )
    )
      throw new Error('Invalid version history')
    if (!request.signal.aborted) {
      entries.value = result
      applySuggestion()
    }
  } catch {
    if (!request.signal.aborted) loadError.value = true
  } finally {
    if (!request.signal.aborted) loading.value = false
  }
}
onMounted(load)
watch(useVersionHistoryRefresh().revision, load)
onBeforeUnmount(() => {
  disposed = true
  activeLoad?.abort()
})

function resetEditor() {
  editingId.value = null
  editingVersion.value = ''
  versionEdited.value = false
  applySuggestion()
  description.value = ''
  dismissMessage(error.value)
  error.value = ''
}
function prepare() {
  resetEditor()
  void load()
}
function editEntry(entry: VersionEntry) {
  if (saving.value || deleteDialogOpen.value) return
  dismissMessage(error.value)
  error.value = ''
  editingId.value = entry.id
  editingVersion.value = entry.versionNumber
  versionNumber.value = entry.versionNumber
  description.value = entry.description
  nextTick(() => versionInput.value?.focus())
}
function entryDeleted(id: number) {
  activeLoad?.abort()
  loading.value = false
  entries.value = entries.value.filter((entry) => entry.id !== id)
  if (editingId.value === id) resetEditor()
  else applySuggestion()
  nextTick(() => versionInput.value?.focus({ preventScroll: true }))
}
function finishClose() {
  transitioning.value = false
  nextTick(() => trigger.value?.$el.focus({ preventScroll: true }))
  if (!savedVersion) return
  show(savedAction, 'success', { version: savedVersion })
  savedVersion = undefined
}
function dateLabel(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? ''
    : new Intl.DateTimeFormat(locale.value === 'fi' ? 'fi-FI' : 'en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(date)
}
async function save() {
  if (!canSave.value) return
  saving.value = true
  dismissMessage(error.value)
  error.value = ''
  const id = editingId.value
  try {
    const response = await apiRequest(
      id === null ? '/api/version-history' : `/api/version-history/${id}`,
      {
        method: id === null ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          versionNumber: versionNumber.value.trim(),
          description: description.value.trim(),
        }),
      },
    )
    if (disposed) return
    if (!response.ok) {
      const problem = await response.json().catch(() => ({}))
      error.value =
        problem.code === 'version_not_newer'
          ? 'versionHistory.notNewer'
          : problem.code === 'version_invalid'
            ? 'versionHistory.invalidNumber'
            : response.status === 409
              ? 'versionHistory.duplicate'
              : response.status === 400
                ? 'versionHistory.validationError'
                : response.status === 404
                  ? 'versionHistory.notFound'
                  : 'versionHistory.saveError'
      show(error.value, 'error')
      return
    }
    const entry: VersionEntry = await response.json()
    if (disposed) return
    activeLoad?.abort()
    loading.value = false
    entries.value = [entry, ...entries.value.filter((previous) => previous.id !== entry.id)].sort(
      (first, second) => second.id - first.id,
    )
    savedVersion = entry.versionNumber
    savedAction = id === null ? 'versionHistory.saved' : 'versionHistory.updated'
    open.value = false
  } catch {
    if (!disposed) {
      error.value = 'versionHistory.saveError'
      show(error.value, 'error')
    }
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <Dialog.Root
    v-model:open="open"
    :persistent-elements="snackbarElements()"
    :close-on-escape="!saving && !deleteDialogOpen"
    :close-on-interact-outside="!saving && !deleteDialogOpen"
    lazy-mount
  >
    <ToolbarTooltip
      v-slot="{ describedby }"
      :text="t('versionHistory.title')"
      class="version-history-tooltip"
    >
      <Dialog.Trigger
        ref="trigger"
        class="version-history-link"
        :aria-label="t('versionHistory.title')"
        :aria-describedby="describedby"
        :disabled="transitioning || saving"
        @click="prepare"
      >
        {{ entries[0]?.versionNumber ?? t('versionHistory.title') }}
      </Dialog.Trigger>
    </ToolbarTooltip>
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
            <Dialog.Content
              class="item-dialog version-history-dialog"
              :hidden="false"
              :aria-busy="saving"
            >
              <Dialog.Title class="item-dialog-title">{{ t('versionHistory.title') }}</Dialog.Title>
              <Dialog.Description class="item-dialog-description">{{
                t('versionHistory.introduction')
              }}</Dialog.Description>
              <form autocomplete="off" class="item-form" @submit.prevent="save">
                <div v-if="editingId !== null" class="version-history-editing">
                  <p role="status">
                    {{ t('versionHistory.editing', { version: editingVersion }) }}
                  </p>
                  <button
                    type="button"
                    class="item-dialog-cancel version-history-cancel-edit"
                    :disabled="saving || deleteDialogOpen"
                    @click="resetEditor"
                  >
                    {{ t('versionHistory.cancelEdit') }}
                  </button>
                </div>
                <fieldset class="item-form-fields" :disabled="saving || deleteDialogOpen">
                  <label class="item-form-field">
                    <span>{{ t('versionHistory.number') }}</span>
                    <input
                      ref="versionInput"
                      v-model="versionNumber"
                      @input="versionEdited = true"
                      type="text"
                      name="VersionNumber"
                      required
                      maxlength="64"
                      autocomplete="off"
                      :aria-invalid="versionValidation ? 'true' : undefined"
                      :aria-describedby="versionValidation ? validationId : undefined"
                    />
                  </label>
                  <label class="item-form-field">
                    <span>{{ t('versionHistory.changes') }}</span>
                    <textarea
                      v-model="description"
                      name="VersionDescription"
                      rows="4"
                      required
                      maxlength="20000"
                      autocomplete="off"
                    ></textarea>
                  </label>
                </fieldset>
                <p
                  v-if="versionValidation || error"
                  :id="validationId"
                  class="item-form-error"
                  role="alert"
                >
                  {{ t(versionValidation || error) }}
                </p>
                <section
                  class="version-history-section"
                  :aria-label="t('versionHistory.history')"
                  :aria-busy="loading"
                >
                  <h3>{{ t('versionHistory.history') }}</h3>
                  <p v-if="loading" role="status">{{ t('versionHistory.loading') }}</p>
                  <div v-if="loadError">
                    <p class="item-form-error" role="alert">{{ t('versionHistory.loadError') }}</p>
                    <button
                      type="button"
                      :disabled="loading || saving || deleteDialogOpen"
                      @click="load"
                    >
                      {{ t('collection.retry') }}
                    </button>
                  </div>
                  <p v-if="!loading && !loadError && !entries.length">
                    {{ t('versionHistory.empty') }}
                  </p>
                  <ol v-if="entries.length" class="version-history-list">
                    <li v-for="(entry, index) in entries" :key="entry.id">
                      <article>
                        <header class="version-history-entry-heading">
                          <div class="version-history-entry-meta">
                            <h4>{{ entry.versionNumber }}</h4>
                            <time :datetime="entry.createdAt">{{
                              dateLabel(entry.createdAt)
                            }}</time>
                          </div>
                          <div class="version-history-entry-actions">
                            <button
                              type="button"
                              class="collection-icon-button collection-edit-button version-history-edit"
                              :aria-label="
                                t('versionHistory.editEntry', { version: entry.versionNumber })
                              "
                              :title="
                                t('versionHistory.editEntry', { version: entry.versionNumber })
                              "
                              :disabled="saving || loading || deleteDialogOpen"
                              @click="editEntry(entry)"
                            >
                              <ToolbarIcon name="wrench" />
                            </button>
                            <DeleteVersionHistoryEntryDialog
                              :entry="entry"
                              :disabled="saving || loading || deleteDialogOpen"
                              @busy="deleteDialogOpen = $event"
                              @deleted="entryDeleted"
                            />
                          </div>
                        </header>
                        <p class="version-history-description">{{ entry.description }}</p>
                      </article>
                      <hr v-if="index < entries.length - 1" />
                    </li>
                  </ol>
                </section>
                <div class="item-dialog-actions">
                  <Dialog.CloseTrigger
                    type="button"
                    class="item-dialog-cancel"
                    :disabled="saving || deleteDialogOpen"
                    >{{ t('collection.cancel') }}</Dialog.CloseTrigger
                  >
                  <button
                    type="submit"
                    class="item-dialog-primary version-history-save"
                    :disabled="!canSave"
                  >
                    {{
                      t(
                        saving
                          ? 'itemForm.saving'
                          : editingId !== null
                            ? 'itemForm.saveChanges'
                            : 'versionHistory.save',
                      )
                    }}
                  </button>
                </div>
              </form>
            </Dialog.Content>
          </Dialog.Positioner>
        </div>
      </Transition>
    </Teleport>
  </Dialog.Root>
</template>
