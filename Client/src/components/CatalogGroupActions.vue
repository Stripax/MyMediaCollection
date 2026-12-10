<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import ToolbarTooltip from './ToolbarTooltip.vue'
import { catalogGroupKey, type CatalogGroup } from '../models/catalogGroups'
import '../style/catalog-groups.css'

defineProps<{ groups: CatalogGroup[] }>()
const emit = defineEmits<{ select: [group: CatalogGroup, trigger: HTMLElement] }>()
const { t } = useI18n({ useScope: 'global' })
</script>
<template>
  <div v-if="groups.length" class="catalog-group-actions">
    <ToolbarTooltip
      v-for="group in groups"
      :key="catalogGroupKey(group)"
      v-slot="{ describedby }"
      :text="t('catalogGroups.open', { name: group.name })"
      portal
    >
      <button
        type="button"
        class="tag-details-button catalog-group-open-button"
        :aria-label="t('catalogGroups.open', { name: group.name })"
        :aria-describedby="describedby"
        aria-haspopup="dialog"
        @click="emit('select', group, $event.currentTarget as HTMLElement)"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v6m0-10v1" />
        </svg>
      </button>
    </ToolbarTooltip>
  </div>
</template>
