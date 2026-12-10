<script setup lang="ts">
import { apiRequest } from '../demo/transport'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Combobox, createListCollection } from '@ark-ui/vue/combobox'
import '../style/select-control.css'
import '../style/manual-franchises.css'
import type { CatalogGroup, TvFranchiseSelection } from '../models/catalogGroups'

const selection = defineModel<TvFranchiseSelection>({ required: true })
const props = defineProps<{ current?: CatalogGroup | null; sessionKey?: string }>()
const { t, locale } = useI18n({ useScope: 'global' })
const entries = ref<CatalogGroup[]>([])
const loaded = ref(false)
const loading = ref(false)
const failed = ref(false)
const open = ref(false)
let request: AbortController | undefined
watch(
  () => props.sessionKey,
  () => {
    request?.abort()
    request = undefined
    loaded.value = false
    loading.value = false
    failed.value = false
    entries.value = []
    open.value = false
  },
)
const choices = computed(() => {
  const all = props.current ? [...entries.value, props.current] : entries.value
  return [...new Map(all.map((entry) => [entry.id, entry])).values()].sort((a, b) =>
    a.name.localeCompare(b.name, locale.value),
  )
})
const normalize = (name: string) => name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
const query = computed(
  () =>
    selection.value.name ??
    choices.value.find((group) => group.id === selection.value.id)?.name ??
    '',
)
const acceptedSelection = ref<TvFranchiseSelection>({ ...selection.value })
watch([() => props.sessionKey, () => props.current?.id], () => {
  acceptedSelection.value = { ...selection.value }
})
const acceptedName = computed(
  () =>
    acceptedSelection.value.name ??
    choices.value.find((group) => group.id === acceptedSelection.value.id)?.name ??
    '',
)
const showAdd = computed(
  () => !!query.value.trim() && normalize(query.value) !== normalize(acceptedName.value),
)
const exact = computed(() =>
  choices.value.find((group) => normalize(group.name) === normalize(query.value)),
)
const candidates = computed(() => {
  const search = normalize(query.value)
  const matches = choices.value
    .filter((group) => normalize(group.name).includes(search))
    .map((group) => ({ value: String(group.id), label: group.name }))
  if (search && !exact.value && loaded.value && !loading.value && !failed.value)
    matches.push({ value: 'new', label: t('tvFranchises.create') })
  return [{ value: '', label: t('tvFranchises.none') }, ...matches]
})
const collection = computed(() => createListCollection({ items: candidates.value }))
const chosen = computed(() => (selection.value.id ? [String(selection.value.id)] : []))
function inputChanged(details: { inputValue: string; reason?: string }) {
  if (details.reason !== 'input-change' && details.reason !== 'clear-trigger') return
  const name = details.inputValue
  const existing = choices.value.find((group) => normalize(group.name) === normalize(name))
  selection.value = !name.trim() ? {} : existing ? { id: existing.id } : { name }
}
function choose(details: { value: string[] }) {
  const value = details.value[0]
  selection.value =
    value === 'new' ? { name: query.value.trim() } : value ? { id: Number(value) } : {}
}
function add() {
  const name = query.value.trim()
  if (!name) return
  selection.value = exact.value ? { id: exact.value.id } : { name }
  acceptedSelection.value = { ...selection.value }
  open.value = false
}
async function load() {
  if (loaded.value || loading.value) return
  const controller = new AbortController()
  request = controller
  loading.value = true
  failed.value = false
  try {
    const response = await apiRequest('/api/tv-franchises', { signal: controller.signal })
    if (!response.ok) throw new Error('TV franchises unavailable')
    const result: CatalogGroup[] = await response.json()
    if (!Array.isArray(result)) throw new Error('Invalid TV franchises response')
    if (!controller.signal.aborted) {
      entries.value = result
      loaded.value = true
    }
  } catch {
    if (!controller.signal.aborted) failed.value = true
  } finally {
    if (request === controller) loading.value = false
  }
}
onBeforeUnmount(() => request?.abort())
</script>

<template>
  <div class="tv-franchise-field" @focusin="load" @pointerdown="load">
    <Combobox.Root
      v-model:open="open"
      :collection="collection"
      :input-value="query"
      :model-value="chosen"
      :open-on-click="true"
      :allow-custom-value="true"
      selection-behavior="preserve"
      :positioning="{ placement: 'bottom-start', gutter: 4, sameWidth: true, strategy: 'fixed' }"
      @input-value-change="inputChanged"
      @value-change="choose"
    >
      <Combobox.Label class="item-form-field movie-series-label"
        ><span>{{ t('tvFranchises.label') }}</span></Combobox.Label
      >
      <Combobox.Control class="item-form-field movie-series-control">
        <Combobox.Input
          name="TvFranchise"
          maxlength="200"
          autocomplete="off"
          :placeholder="t('tvFranchises.search')"
        />
        <Combobox.Trigger class="movie-series-trigger" :aria-label="t('tvFranchises.search')">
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
          <Combobox.Positioner v-if="open" class="select-control-positioner">
            <Combobox.Content class="select-control-listbox" :hidden="false">
              <Combobox.Item
                v-for="entry in candidates"
                :key="entry.value"
                :item="entry"
                class="select-control-option"
                ><Combobox.ItemText>{{ entry.label }}</Combobox.ItemText></Combobox.Item
              >
            </Combobox.Content>
          </Combobox.Positioner>
        </Transition>
      </Teleport>
    </Combobox.Root>
    <button v-if="showAdd" type="button" class="tv-franchise-add manual-franchise-add" @click="add">
      {{ t('tvFranchises.add') }}
    </button>
    <p v-if="loading" class="tv-franchise-loading-status" role="status">
      {{ t('tvFranchises.loading') }}
    </p>
    <p v-if="failed" role="alert">
      {{ t('tvFranchises.loadError') }}
      <button type="button" @click="load">{{ t('tvFranchises.retry') }}</button>
    </p>
  </div>
</template>

<style src="../style/tv-franchises.css"></style>
