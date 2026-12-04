<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import '../style/catalog-groups.css'
import ToolbarTooltip from './ToolbarTooltip.vue'
import { catalogGroupKey, type CatalogGroup } from '../models/catalogGroups'
defineProps<{ groups: CatalogGroup[] }>()
const emit = defineEmits<{ select: [group: CatalogGroup, trigger: HTMLElement] }>()
const { t } = useI18n({ useScope: 'global' })
</script>

<template>
  <div v-if="groups.length" class="catalog-group-badges">
    <ToolbarTooltip
      v-for="group in groups"
      :key="catalogGroupKey(group)"
      v-slot="{ describedby }"
      :text="t('catalogGroups.open', { name: group.name })"
      class="collection-action-tooltip"
    >
      <button
        type="button"
        class="catalog-group-badge"
        :data-source="group.source"
        :aria-label="t('catalogGroups.open', { name: group.name })"
        :aria-describedby="describedby"
        aria-haspopup="dialog"
        @click="emit('select', group, $event.currentTarget as HTMLElement)"
      >
        {{ group.name }}
      </button>
    </ToolbarTooltip>
  </div>
</template>
