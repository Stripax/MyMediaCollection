<script setup lang="ts">
import ToolbarTooltip from './ToolbarTooltip.vue'
import '../style/info-button.css'

defineProps<{ text: string }>()
</script>

<template>
  <ToolbarTooltip
    v-slot="{ describedby }"
    :text="text"
    portal
    show-on-focus
    class="app-settings-help-tooltip"
  >
    <span
      class="info-btn-glass app-settings-help"
      role="img"
      tabindex="0"
      :aria-label="text"
      :aria-describedby="describedby"
      >i</span
    >
  </ToolbarTooltip>
</template>
