<script setup lang="ts">
import { ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import ToolbarTooltip from './ToolbarTooltip.vue'
import SettingsHelp from './SettingsHelp.vue'

defineProps<{ title: string; help?: string }>()
const { t } = useI18n({ useScope: 'global' })
const expanded = ref(true)
const id = useId()
</script>

<template>
  <section class="app-settings-section">
    <h3 class="app-settings-section-heading">
      <span>{{ title }}</span>
      <SettingsHelp v-if="help && expanded" :text="help" />
      <ToolbarTooltip
        v-slot="{ describedby }"
        :text="t(expanded ? 'appSettings.hideSettings' : 'appSettings.showSettings')"
        portal
        show-on-focus
      >
        <button
          type="button"
          class="app-settings-section-toggle"
          :aria-expanded="expanded"
          :aria-controls="id"
          :aria-describedby="describedby"
          :aria-label="`${t(expanded ? 'appSettings.hideSettings' : 'appSettings.showSettings')}: ${title}`"
          @click="expanded = !expanded"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
            :class="{ 'app-settings-section-arrow-expanded': expanded }"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </ToolbarTooltip>
    </h3>
    <Transition name="settings-section">
      <div
        v-show="expanded"
        :id="id"
        class="app-settings-section-panel"
        :inert="expanded ? undefined : true"
        :aria-hidden="!expanded"
      >
        <div class="app-settings-section-clip"><slot /></div>
      </div>
    </Transition>
  </section>
</template>
