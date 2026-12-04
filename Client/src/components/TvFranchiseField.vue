<script setup lang="ts">
import { apiRequest } from '../demo/transport'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import SelectControl from './SelectControl.vue'
import type { CatalogGroup, TvFranchiseSelection } from '../models/catalogGroups'

const selection = defineModel<TvFranchiseSelection>({ required: true })
const props = defineProps<{ current?: CatalogGroup | null; sessionKey?: string }>()
const { t, locale } = useI18n({ useScope: 'global' })
const entries = ref<CatalogGroup[]>([])
const loaded = ref(false)
const loading = ref(false)
const failed = ref(false)
let request: AbortController | undefined
watch(
  () => props.sessionKey,
  () => {
    request?.abort()
    request = undefined
    loaded.value = false
    loading.value = false
    failed.value = false
  },
)
const choices = computed(() => {
  const all = props.current ? [...entries.value, props.current] : entries.value
  return [...new Map(all.map((entry) => [entry.id, entry])).values()].sort((a, b) =>
    a.name.localeCompare(b.name, locale.value),
  )
})
const value = computed({
  get: () => (selection.value.name !== undefined ? 'new' : String(selection.value.id ?? '')),
  set: (value: string) => {
    selection.value = value === 'new' ? { name: '' } : value ? { id: Number(value) } : {}
  },
})
const newName = computed({
  get: () => selection.value.name ?? '',
  set: (name: string) => {
    selection.value = { name }
  },
})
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
    <label class="item-form-field">
      <span>{{ t('tvFranchises.label') }}</span>
      <SelectControl>
        <select v-model="value" name="TvFranchise">
          <option value="">{{ t('tvFranchises.none') }}</option>
          <option v-for="entry in choices" :key="entry.id" :value="String(entry.id)">
            {{ entry.name }}
          </option>
          <option value="new">{{ t('tvFranchises.create') }}</option>
        </select>
      </SelectControl>
    </label>
    <p v-if="loading" class="tv-franchise-loading-status" role="status">
      {{ t('tvFranchises.loading') }}
    </p>
    <p v-if="failed" role="alert">
      {{ t('tvFranchises.loadError') }}
      <button type="button" @click="load">{{ t('tvFranchises.retry') }}</button>
    </p>
    <label v-if="value === 'new'" class="item-form-field">
      <span>{{ t('tvFranchises.newName') }}</span>
      <input
        v-model="newName"
        name="NewTvFranchiseName"
        required
        maxlength="200"
        autocomplete="off"
      />
    </label>
  </div>
</template>

<style src="../style/tv-franchises.css"></style>
