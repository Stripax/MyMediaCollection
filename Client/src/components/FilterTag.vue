<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import ToolbarTooltip from './ToolbarTooltip.vue'
import '../style/filter-tags.css'
defineOptions({ inheritAttrs: false })
defineProps<{ name: string; selected?: boolean; tooltip?: string; tooltipClass?: string }>()
const emit = defineEmits<{ select: [] }>()
const { t } = useI18n({ useScope: 'global' })
</script>
<template>
  <ToolbarTooltip
    v-slot="{ describedby }"
    :text="tooltip ?? t(selected ? 'tagFilters.clear' : 'tagFilters.apply', { name })"
    :class="tooltipClass"
    portal
  >
    <button
      v-bind="$attrs"
      type="button"
      class="collection-filter-tag"
      :aria-pressed="!!selected"
      :aria-describedby="describedby"
      @click="emit('select')"
    >
      <slot>{{ name }}</slot>
    </button>
  </ToolbarTooltip>
</template>
