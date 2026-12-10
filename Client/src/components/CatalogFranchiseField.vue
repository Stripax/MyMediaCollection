<script setup lang="ts">
import { apiRequest } from '../demo/transport'
import { Combobox, createListCollection } from '@ark-ui/vue/combobox'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  catalogGroupKey,
  manualGroupTextKey,
  type CatalogGroup,
  type ManualGroupSelection,
} from '../models/catalogGroups'
import '../style/select-control.css'
import '../style/manual-franchises.css'

const selections = defineModel<ManualGroupSelection[]>({ required: true })
const props = withDefaults(
  defineProps<{
    mediaType?: number
    sessionKey: string
    current?: CatalogGroup[] | null
    providerGroups?: CatalogGroup[] | null
  }>(),
  { mediaType: 1 },
)
const { t, locale } = useI18n({ useScope: 'global' })
const providerSource = computed(() =>
  props.mediaType === 6 ? 'LOCAL' : props.mediaType === 3 ? 'IGDB' : 'TMDB',
)
const text = (key: string) => t(manualGroupTextKey(props.mediaType, key))
const entries = ref<CatalogGroup[]>([])
const query = ref('')
const open = ref(false)
const chosen = ref<string[]>([])
const touched = ref(false)
const loading = ref(false)
const failed = ref(false)
const loaded = ref(false)
let request: AbortController | undefined
const normalize = (name: string) => name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
const providerSeries = computed(() =>
  props.providerGroups?.find((group) => group.source === providerSource.value),
)
const showAdd = computed(
  () =>
    !!query.value.trim() && normalize(query.value) !== normalize(providerSeries.value?.name ?? ''),
)
const allGroups = computed(() =>
  [
    ...new Map(
      [...entries.value, ...(props.current ?? []), ...(props.providerGroups ?? [])]
        .filter((group) => group.source === providerSource.value || group.source === 'LOCAL')
        .map((group) => [catalogGroupKey(group), group]),
    ).values(),
  ].sort((a, b) => a.name.localeCompare(b.name, locale.value)),
)
const exact = computed(() =>
  allGroups.value.find((group) => normalize(group.name) === normalize(query.value)),
)
const duplicate = computed(() =>
  selections.value.some(
    (group) =>
      (exact.value && group.id === exact.value.id && group.source === exact.value.source) ||
      normalize(group.name ?? '') === normalize(query.value),
  ),
)
const candidates = computed(() => {
  const search = normalize(query.value)
  const matches = allGroups.value
    .filter((group) => normalize(group.name).includes(search))
    .map((group) => ({ value: catalogGroupKey(group), label: group.name }))
  if (search && !exact.value && !duplicate.value && loaded.value && !loading.value && !failed.value)
    matches.push({ value: 'new', label: text('create') })
  return matches
})
const collection = computed(() => createListCollection({ items: candidates.value }))

function prefill() {
  if (touched.value || selections.value.length) return
  const group = providerSeries.value
  query.value = group?.name ?? ''
  chosen.value = group ? [catalogGroupKey(group)] : []
}
watch(
  [() => props.sessionKey, () => props.mediaType],
  () => {
    request?.abort()
    request = undefined
    entries.value = []
    loaded.value = loading.value = failed.value = touched.value = open.value = false
    query.value = ''
    chosen.value = []
    prefill()
  },
  { immediate: true },
)
watch(() => props.providerGroups, prefill, { deep: true })
async function load() {
  if (loaded.value || loading.value) return
  const controller = new AbortController()
  request = controller
  loading.value = true
  failed.value = false
  try {
    const response = await apiRequest(`/api/catalog-groups?mediaType=${props.mediaType}`, {
      signal: controller.signal,
    })
    if (!response.ok) throw new Error('Unavailable')
    const result = await response.json()
    if (!Array.isArray(result)) throw new Error('Invalid response')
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
function inputChanged(details: { inputValue: string; reason?: string }) {
  if (details.reason !== 'input-change' && details.reason !== 'clear-trigger') return
  touched.value = true
  query.value = details.inputValue
  chosen.value = []
}
function choose(details: { value: string[] }) {
  chosen.value = details.value
  const group = allGroups.value.find((group) => catalogGroupKey(group) === details.value[0])
  if (group) query.value = group.name
  touched.value = true
}
function add() {
  const name = query.value.trim()
  if (!name || duplicate.value || selections.value.length >= 20) return
  selections.value = [
    ...selections.value,
    exact.value
      ? { source: exact.value.source, id: exact.value.id, name: exact.value.name }
      : { name },
  ]
  touched.value = true
  query.value = ''
  chosen.value = []
  open.value = false
}
defineExpose({
  commit() {
    add()
    return true
  },
})
onBeforeUnmount(() => request?.abort())
</script>

<template>
  <section
    class="manual-franchise-field movie-series-field"
    :aria-label="text('label')"
    @focusin="load"
    @pointerdown="load"
  >
    <Combobox.Root
      v-model:open="open"
      :collection="collection"
      :input-value="query"
      :model-value="chosen"
      :disabled="selections.length >= 20"
      :open-on-click="true"
      :allow-custom-value="true"
      selection-behavior="preserve"
      :positioning="{ placement: 'bottom-start', gutter: 4, sameWidth: true, strategy: 'fixed' }"
      @input-value-change="inputChanged"
      @value-change="choose"
    >
      <Combobox.Label class="item-form-field movie-series-label"
        ><span>{{ text('label') }}</span></Combobox.Label
      >
      <Combobox.Control class="item-form-field movie-series-control">
        <Combobox.Input
          :name="mediaType === 6 ? 'BookSeries' : mediaType === 3 ? 'GameFranchise' : 'MovieSeries'"
          maxlength="200"
          autocomplete="off"
          :placeholder="text('choose')"
        />
        <Combobox.Trigger class="movie-series-trigger" :aria-label="text('choose')">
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
              >
                <Combobox.ItemText>{{ entry.label }}</Combobox.ItemText>
              </Combobox.Item>
              <p v-if="loading" class="movie-series-status" role="status">
                {{ text('loading') }}
              </p>
            </Combobox.Content>
          </Combobox.Positioner>
        </Transition>
      </Teleport>
    </Combobox.Root>
    <button
      v-if="showAdd"
      type="button"
      class="manual-franchise-add"
      :disabled="duplicate || selections.length >= 20"
      @click="add"
    >
      {{ text('add') }}
    </button>
    <p v-if="failed" role="alert">
      {{ text('loadError') }}
      <button type="button" @click="load">{{ t('catalogGroups.retry') }}</button>
    </p>
    <ul v-if="selections.length" class="manual-franchise-selections">
      <li v-for="(group, index) in selections" :key="`${group.source}:${group.id}:${index}`">
        <span>{{ group.name }}</span
        ><button
          type="button"
          :aria-label="t('manualFranchises.remove', { name: group.name ?? '' })"
          @click="selections = selections.filter((_, i) => i !== index)"
        >
          ×
        </button>
      </li>
    </ul>
    <small>{{ text('hint') }}</small>
  </section>
</template>
