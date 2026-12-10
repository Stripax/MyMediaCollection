<script setup lang="ts">
import { apiRequest } from '../demo/transport'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import SelectControl from './SelectControl.vue'
import '../style/manual-franchises.css'
import {
  catalogGroupKey,
  itemCatalogGroups,
  manualGroupTextKey,
  type CatalogGroup,
} from '../models/catalogGroups'
import type { CollectionItem } from '../models/collection'
import { displayItemName } from '../models/itemNames'
import { useSnackbar } from '../composables/useSnackbar'
const props = defineProps<{ group: CatalogGroup; mediaType: number; items: CollectionItem[] }>()
const emit = defineEmits<{ saved: []; busy: [value: boolean] }>()
const { t, locale } = useI18n({ useScope: 'global' })
const text = (key: string) => t(manualGroupTextKey(props.mediaType, key))
const { show } = useSnackbar()
const id = ref('')
const saving = ref(false)
const failed = ref(false)
const choices = computed(() =>
  props.items
    .filter(
      (item) =>
        item.mediaType === props.mediaType &&
        !itemCatalogGroups(item).some(
          (group) => catalogGroupKey(group) === catalogGroupKey(props.group),
        ),
    )
    .sort((a, b) =>
      displayItemName(a, locale.value).localeCompare(
        displayItemName(b, locale.value),
        locale.value,
      ),
    ),
)
async function link() {
  const item = choices.value.find((item) => String(item.id) === id.value)
  if (!item || saving.value) return
  saving.value = true
  emit('busy', true)
  failed.value = false
  try {
    const response = await apiRequest(`/api/collection/${item.id}/catalog-groups`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: props.group.source, id: props.group.id }),
    })
    if (!response.ok) throw new Error('Could not link')
    show(
      manualGroupTextKey(props.mediaType, 'linked'),
      'success',
      { name: displayItemName(item, locale.value) },
      item.id,
    )
    id.value = ''
    emit('saved')
  } catch {
    failed.value = true
  } finally {
    saving.value = false
    emit('busy', false)
  }
}
</script>
<template>
  <section class="manual-franchise-link" :aria-label="text('linkTitle')">
    <label class="item-form-field"
      ><span>{{ text('linkTitle') }}</span
      ><SelectControl
        ><select v-model="id" name="LinkFranchiseItem" :disabled="saving || !choices.length">
          <option value="">{{ t('manualFranchises.chooseItem') }}</option>
          <option v-for="item in choices" :key="item.id" :value="String(item.id)">
            {{ displayItemName(item, locale) }}
          </option>
        </select></SelectControl
      ></label
    >
    <button type="button" class="positive-button" :disabled="!id || saving" @click="link">
      {{ text('link') }}
    </button>
    <p v-if="failed" role="alert">{{ text('linkError') }}</p>
  </section>
</template>
