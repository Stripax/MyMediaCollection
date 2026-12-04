<script setup lang="ts">
import { apiRequest } from '../demo/transport'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import SelectControl from './SelectControl.vue'
import '../style/manual-franchises.css'
import {
  catalogGroupKey,
  type CatalogGroup,
  type ManualGroupSelection,
} from '../models/catalogGroups'

const selections = defineModel<ManualGroupSelection[]>({ required: true })
const props = defineProps<{
  mediaType: number
  sessionKey: string
  current?: CatalogGroup[] | null
}>()
const { t, locale } = useI18n({ useScope: 'global' })
const entries = ref<CatalogGroup[]>([])
const choice = ref('')
const newName = ref('')
const loading = ref(false)
const failed = ref(false)
let loaded = false
let request: AbortController | undefined
watch([() => props.mediaType, () => props.sessionKey], () => {
  request?.abort()
  request = undefined
  loaded = false
  loading.value = false
  failed.value = false
  entries.value = []
  choice.value = ''
  newName.value = ''
})
const options = computed(() =>
  [
    ...new Map(
      [...entries.value, ...(props.current ?? [])].map((group) => [catalogGroupKey(group), group]),
    ).values(),
  ]
    .filter(
      (group) =>
        !selections.value.some((value) => value.id === group.id && value.source === group.source),
    )
    .sort((a, b) => a.name.localeCompare(b.name, locale.value)),
)
async function load() {
  if (loaded || loading.value) return
  const controller = new AbortController()
  request = controller
  loading.value = true
  failed.value = false
  try {
    const response = await apiRequest(`/api/catalog-groups?mediaType=${props.mediaType}`, {
      signal: controller.signal,
    })
    if (!response.ok) throw new Error('Unavailable')
    const result: CatalogGroup[] = await response.json()
    if (!Array.isArray(result)) throw new Error('Invalid response')
    if (!controller.signal.aborted) {
      entries.value = result
      loaded = true
    }
  } catch {
    if (!controller.signal.aborted) failed.value = true
  } finally {
    if (request === controller) loading.value = false
  }
}
function add() {
  if (selections.value.length >= 20) return
  const group = options.value.find((group) => catalogGroupKey(group) === choice.value)
  if (group)
    selections.value = [
      ...selections.value,
      { source: group.source, id: group.id, name: group.name },
    ]
  else if (choice.value === 'new' && newName.value.trim())
    selections.value = [...selections.value, { name: newName.value.trim() }]
  else return
  choice.value = ''
  newName.value = ''
}
defineExpose({
  commit() {
    if (choice.value === 'new' && !newName.value.trim()) return false
    if (choice.value) add()
    return true
  },
})
onBeforeUnmount(() => request?.abort())
</script>
<template>
  <section
    class="manual-franchise-field"
    :aria-label="t('manualFranchises.label')"
    @focusin="load"
    @pointerdown="load"
  >
    <label class="item-form-field"
      ><span>{{ t('manualFranchises.label') }}</span
      ><SelectControl
        ><select v-model="choice" name="ManualFranchise" :disabled="selections.length >= 20">
          <option value="">{{ t('manualFranchises.choose') }}</option>
          <option
            v-for="group in options"
            :key="catalogGroupKey(group)"
            :value="catalogGroupKey(group)"
          >
            {{ group.name }}
          </option>
          <option value="new">{{ t('manualFranchises.create') }}</option>
        </select></SelectControl
      ></label
    >
    <label v-if="choice === 'new'" class="item-form-field"
      ><span>{{ t('manualFranchises.name') }}</span
      ><input v-model="newName" name="NewManualFranchise" maxlength="200" autocomplete="off"
    /></label>
    <button
      type="button"
      class="manual-franchise-add"
      :disabled="!choice || (choice === 'new' && !newName.trim()) || selections.length >= 20"
      @click="add"
    >
      {{ t('manualFranchises.add') }}
    </button>
    <p v-if="failed" role="alert">
      {{ t('manualFranchises.loadError') }}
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
    <small>{{ t('manualFranchises.hint') }}</small>
  </section>
</template>
