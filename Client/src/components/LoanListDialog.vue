<script setup lang="ts">
import { apiRequest } from '../demo/transport'
import { Dialog } from '@ark-ui/vue/dialog'
import { Combobox, createListCollection } from '@ark-ui/vue/combobox'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useLoanList } from '../composables/useLoanList'
import { useCollectionRefresh } from '../composables/useCollectionRefresh'
import { useSnackbar, snackbarElements } from '../composables/useSnackbar'
import { physicalVersions, type LoanEntry } from '../models/loans'
import {
  bookFormats,
  musicFormats,
  mediaFormats,
  boardGameFormats,
  gamePlatforms,
  mediaCategories,
  type CollectionItem,
  type CollectionVersion,
} from '../models/collection'
import { displayItemName } from '../models/itemNames'
import SelectControl from './SelectControl.vue'
import ToolbarIcon from './ToolbarIcon.vue'
import ToolbarTooltip from './ToolbarTooltip.vue'
import '../style/collection-item-dialog.css'
import '../style/loans.css'

const { t, locale } = useI18n({ useScope: 'global' })
const { open, selectedItemId } = useLoanList()
const { revision, refresh } = useCollectionRefresh()
const { show } = useSnackbar()
const items = ref<CollectionItem[]>([])
const loans = ref<LoanEntry[]>([])
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const query = ref('')
const itemMenuOpen = ref(false)
const selectedId = ref('')
const versionId = ref('')
const borrower = ref('')
let request: AbortController | undefined
let generation = 0
const availableVersions = (item: CollectionItem) =>
  physicalVersions(item).filter(
    (version) =>
      !loans.value.some(
        (loan) => loan.collectionItemId === item.id && loan.versionId === version.id,
      ),
  )
const choices = computed(() =>
  items.value
    .filter((item) => availableVersions(item).length)
    .sort((a, b) =>
      displayItemName(a, locale.value).localeCompare(
        displayItemName(b, locale.value),
        locale.value,
      ),
    ),
)
const selected = computed(() => choices.value.find((item) => String(item.id) === selectedId.value))
function itemLabel(item: CollectionItem) {
  return `${displayItemName(item, locale.value)} · ${category(item)}`
}
const itemOptions = computed(() => {
  const search =
    selected.value && query.value === itemLabel(selected.value)
      ? ''
      : query.value.trim().toLocaleLowerCase(locale.value)
  return choices.value
    .filter((item) => itemLabel(item).toLocaleLowerCase(locale.value).includes(search))
    .map((item) => ({ value: String(item.id), label: itemLabel(item) }))
})
const itemCollection = computed(() => createListCollection({ items: itemOptions.value }))
function searchItems(details: { inputValue: string; reason?: string }) {
  if (details.reason !== 'input-change' && details.reason !== 'clear-trigger') return
  query.value = details.inputValue
  selectedId.value = ''
}
function selectItem(details: { value: string[] }) {
  selectedId.value = details.value[0] ?? ''
  if (selected.value) query.value = itemLabel(selected.value)
}
watch([selectedId, locale], () => {
  if (selected.value) query.value = itemLabel(selected.value)
})
watch(choices, () => {
  if (selectedId.value && !selected.value) selectedId.value = query.value = ''
})
const versions = computed(() => (selected.value ? availableVersions(selected.value) : []))
watch(versions, (values) => {
  if (!values.some((version) => String(version.id) === versionId.value))
    versionId.value = values[0] ? String(values[0].id) : ''
})
function category(item: CollectionItem) {
  const entry = mediaCategories.find((category) => category.value === item.mediaType)
  return entry ? t(entry.label) : ''
}
function variant(item: CollectionItem, version?: CollectionVersion) {
  if (!version) return ''
  const options =
    item.mediaType === 3
      ? gamePlatforms
      : item.mediaType === 6
        ? bookFormats
        : item.mediaType === 5
          ? musicFormats
          : item.mediaType === 4
            ? boardGameFormats
            : mediaFormats
  const option = options.find(
    (option) => option.value === (item.mediaType === 3 ? version.platform : version.mediaFormat),
  )
  if (!option) return t('common.other')
  return option.value === 99
    ? t('common.other')
    : item.mediaType === 6 || item.mediaType === 4
      ? t(option.label)
      : item.mediaType === 5
        ? t(`music.formats.${option.value}`)
        : option.label
}
const rows = computed(() =>
  loans.value.flatMap((loan) => {
    const item = items.value.find((item) => item.id === loan.collectionItemId)
    return item
      ? [
          {
            loan,
            item,
            version: physicalVersions(item).find((version) => version.id === loan.versionId),
          },
        ]
      : []
  }),
)
async function load() {
  request?.abort()
  request = new AbortController()
  const current = ++generation
  loading.value = true
  error.value = ''
  try {
    const data = await Promise.all(
      ['/api/collection', '/api/loans'].map(async (url) => {
        const response = await apiRequest(url, { signal: request!.signal })
        if (!response.ok) throw Error()
        const data = await response.json()
        if (!Array.isArray(data)) throw Error()
        return data
      }),
    )
    if (current !== generation || !open.value) return
    items.value = data[0]!
    loans.value = data[1]!
  } catch {
    if (current === generation && !request?.signal.aborted) error.value = 'loans.loadError'
  } finally {
    if (current === generation) loading.value = false
  }
}
watch(open, async (value) => {
  if (!value) {
    request?.abort()
    generation++
    loading.value = false
    return
  }
  query.value = borrower.value = selectedId.value = versionId.value = ''
  itemMenuOpen.value = false
  await load()
  if (
    selectedItemId.value !== null &&
    choices.value.some((item) => item.id === selectedItemId.value)
  )
    selectedId.value = String(selectedItemId.value)
})
watch(revision, () => {
  if (open.value && !saving.value) void load()
})
onBeforeUnmount(() => {
  request?.abort()
  open.value = false
})
async function save() {
  const item = selected.value
  if (!item || versionId.value === '' || !borrower.value.trim() || loading.value || saving.value)
    return
  saving.value = true
  error.value = ''
  try {
    const response = await apiRequest('/api/loans', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        collectionItemId: item.id,
        versionId: Number(versionId.value),
        borrower: borrower.value.trim(),
      }),
    })
    if (!response.ok) {
      const data = await response.json().catch(() => ({}))
      error.value =
        data.code === 'loan_already_lent'
          ? 'loans.alreadyLent'
          : data.code === 'loan_physical_only'
            ? 'loans.physicalOnly'
            : 'loans.saveError'
      show(error.value, 'error')
      if (response.status === 409) await load()
      return
    }
    show('loans.saved', 'success', { name: displayItemName(item, locale.value) }, item.id)
    borrower.value = ''
    refresh()
    await load()
  } catch {
    error.value = 'loans.saveError'
    show(error.value, 'error')
  } finally {
    saving.value = false
  }
}
async function returned(loan: LoanEntry, item: CollectionItem) {
  if (saving.value || loading.value) return
  saving.value = true
  error.value = ''
  try {
    const response = await apiRequest(`/api/loans/${loan.id}/return`, { method: 'POST' })
    if (!response.ok) throw Error()
    show('loans.returned', 'success', { name: displayItemName(item, locale.value) }, item.id)
    refresh()
    await load()
  } catch {
    error.value = 'loans.returnError'
    show(error.value, 'error')
  } finally {
    saving.value = false
  }
}
</script>
<template>
  <Dialog.Root
    v-model:open="open"
    :persistent-elements="snackbarElements()"
    :close-on-escape="!saving"
    :close-on-interact-outside="!saving"
    lazy-mount
  >
    <ToolbarTooltip v-slot="{ describedby }" :text="t('loans.tooltip')">
      <Dialog.Trigger
        type="button"
        class="loans-link"
        :aria-describedby="describedby"
        @click="selectedItemId = null"
        ><ToolbarIcon name="hand" />{{ t('loans.title') }}</Dialog.Trigger
      >
    </ToolbarTooltip>
    <Teleport to="body">
      <Transition name="item-modal">
        <div v-if="open" class="item-dialog-layer">
          <Dialog.Backdrop class="item-dialog-backdrop" :hidden="false" />
          <Dialog.Positioner class="item-dialog-positioner">
            <Dialog.Content class="item-dialog loans-dialog" :hidden="false">
              <Dialog.Title class="item-dialog-title">{{ t('loans.title') }}</Dialog.Title>
              <Dialog.Description class="item-dialog-description">{{
                t('loans.description')
              }}</Dialog.Description>
              <p v-if="error" role="alert">{{ t(error) }}</p>
              <p v-if="loading" role="status">{{ t('loans.loading') }}</p>
              <form class="item-form loan-form" autocomplete="off" @submit.prevent="save">
                <fieldset
                  class="item-form-fields"
                  :disabled="saving || loading || error === 'loans.loadError'"
                >
                  <Combobox.Root
                    v-model:open="itemMenuOpen"
                    class="item-form-field loan-item-select"
                    :collection="itemCollection"
                    :model-value="selectedId ? [selectedId] : []"
                    :input-value="query"
                    :disabled="saving || loading || error === 'loans.loadError'"
                    :open-on-click="true"
                    selection-behavior="preserve"
                    :positioning="{
                      placement: 'bottom-start',
                      gutter: 4,
                      sameWidth: true,
                      strategy: 'fixed',
                    }"
                    @input-value-change="searchItems"
                    @value-change="selectItem"
                  >
                    <Combobox.Label>{{ t('loans.item') }}</Combobox.Label>
                    <Combobox.Control class="loan-item-control">
                      <Combobox.Input
                        name="LoanItem"
                        :placeholder="t('loans.searchChoose')"
                        autocomplete="off"
                        maxlength="500"
                        required
                      />
                      <Combobox.Trigger
                        type="button"
                        class="loan-item-trigger"
                        :aria-label="t('loans.choose')"
                      >
                        <svg
                          class="select-control-arrow"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="1.75"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          aria-hidden="true"
                        >
                          <path d="m6 9 6 6 6-6" />
                        </svg>
                      </Combobox.Trigger>
                    </Combobox.Control>
                    <Teleport to="body">
                      <Transition name="select-options">
                        <Combobox.Positioner v-if="itemMenuOpen" class="select-control-positioner">
                          <Combobox.Content class="select-control-listbox" :hidden="false">
                            <Combobox.Item
                              v-for="option in itemOptions"
                              :key="option.value"
                              :item="option"
                              class="select-control-option"
                            >
                              <Combobox.ItemText>{{ option.label }}</Combobox.ItemText>
                            </Combobox.Item>
                            <p v-if="!itemOptions.length" class="loan-item-empty" role="status">
                              {{ t('loans.noAvailable') }}
                            </p>
                          </Combobox.Content>
                        </Combobox.Positioner>
                      </Transition>
                    </Teleport>
                  </Combobox.Root>
                  <label v-if="selected && versions.length > 1" class="item-form-field"
                    ><span>{{ t('loans.version') }}</span
                    ><SelectControl
                      ><select v-model="versionId" name="LoanVersion" required>
                        <option
                          v-for="version in versions"
                          :key="version.id"
                          :value="String(version.id)"
                        >
                          {{ variant(selected, version) }}
                        </option>
                      </select></SelectControl
                    ></label
                  >
                  <label class="item-form-field"
                    ><span>{{ t('loans.borrower') }}</span
                    ><input v-model="borrower" name="LoanBorrower" maxlength="200" required
                  /></label>
                  <button
                    type="submit"
                    class="positive-button"
                    :disabled="!selected || versionId === '' || !borrower.trim()"
                  >
                    {{ t('loans.add') }}
                  </button>
                </fieldset>
              </form>
              <p v-if="!loading && !error && !choices.length">{{ t('loans.noAvailable') }}</p>
              <div class="loans-table-scroll">
                <table class="loans-table">
                  <thead>
                    <tr>
                      <th>{{ t('itemForm.name') }}</th>
                      <th>{{ t('loans.borrower') }}</th>
                      <th>{{ t('loans.createdAt') }}</th>
                      <th>{{ t('collection.actions') }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="{ loan, item, version } in rows"
                      :key="loan.id"
                      :class="{ 'loan-highlight': selectedItemId === item.id }"
                    >
                      <td>
                        {{ displayItemName(item, locale)
                        }}<small>{{ variant(item, version) }}</small>
                      </td>
                      <td>{{ loan.borrower }}</td>
                      <td>
                        <time :datetime="loan.createdAt">{{
                          new Date(loan.createdAt).toLocaleString(
                            locale === 'fi' ? 'fi-FI' : 'en-GB',
                          )
                        }}</time>
                      </td>
                      <td>
                        <button
                          type="button"
                          class="positive-button"
                          :disabled="saving || loading"
                          @click="returned(loan, item)"
                        >
                          {{ t('loans.markReturned') }}
                        </button>
                      </td>
                    </tr>
                    <tr v-if="!loading && !rows.length">
                      <td colspan="4">{{ t('loans.empty') }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div class="item-dialog-actions">
                <Dialog.CloseTrigger type="button" class="item-dialog-cancel" :disabled="saving">{{
                  t('catalogGroups.close')
                }}</Dialog.CloseTrigger>
              </div>
            </Dialog.Content>
          </Dialog.Positioner>
        </div>
      </Transition>
    </Teleport>
  </Dialog.Root>
</template>
