<script setup lang="ts">
import { nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import AppSettingsDialog from './AppSettingsDialog.vue'
import { Menu } from '@ark-ui/vue/menu'
import ToolbarTooltip from './ToolbarTooltip.vue'
import ToolbarIcon from './ToolbarIcon.vue'
import ThemePreview from './ThemePreview.vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import LanguageSelector from './LanguageSelector.vue'
import VersionHistoryDialog from './VersionHistoryDialog.vue'
import WishlistDialog from './WishlistDialog.vue'
import LoanListDialog from './LoanListDialog.vue'
import { loadItemNameLanguage } from '../composables/useItemNameLanguage'
import { loadItemDescriptionLanguage } from '../composables/useItemDescriptionLanguage'

// Saved choices take precedence over the device defaults.
const { t, locale: language } = useI18n({ useScope: 'global' })
const brandIcon = `${import.meta.env.BASE_URL}favicon.svg`
loadItemNameLanguage()
loadItemDescriptionLanguage()
const emit = defineEmits<{
  'theme-change': [theme: string]
  'matrix-rain-change': [enabled: boolean]
  'matrix-rain-settings-change': [
    settings: { speed: number; brightness: number; density: number; characterSpeed: number },
  ]
}>()

function readPreference(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function savePreference(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Settings still work for this session when browser storage is unavailable.
  }
}

function readNumberPreference(key: string, fallback: number, min: number, max: number) {
  const stored = readPreference(key)
  const value = stored === null ? NaN : Number(stored)
  return Number.isFinite(value) && value >= min && value <= max ? value : fallback
}

function deviceLanguage() {
  try {
    const preferred = navigator.languages?.[0] || navigator.language
    return typeof preferred === 'string' && /^fi(?:-|$)/i.test(preferred.trim()) ? 'fi' : 'en'
  } catch {
    return 'en'
  }
}

function deviceTheme() {
  try {
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

const savedLanguage = readPreference('mmc-language')
language.value = savedLanguage === 'fi' || savedLanguage === 'en' ? savedLanguage : deviceLanguage()
const savedTheme = readPreference('mmc-theme')
const theme = ref(
  savedTheme === 'light' || savedTheme === 'dark' || savedTheme === 'black'
    ? savedTheme
    : deviceTheme(),
)
let themeTransitionTimer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => {
  clearTimeout(themeTransitionTimer)
  delete document.documentElement.dataset.themeChanging
})
const matrixRain = ref(readPreference('mmc-matrix-rain') !== 'false')
const rainDefaults = { speed: 100, brightness: 55, density: 100, characterSpeed: 50 }
const rainSettings = reactive({
  speed: readNumberPreference('mmc-matrix-rain-speed', rainDefaults.speed, 25, 200),
  brightness: readNumberPreference('mmc-matrix-rain-brightness', rainDefaults.brightness, 10, 100),
  density: readNumberPreference('mmc-matrix-rain-density', rainDefaults.density, 0, 300),
  characterSpeed: readNumberPreference(
    'mmc-matrix-rain-character-speed',
    rainDefaults.characterSpeed,
    0,
    100,
  ),
})
const themeMenuOpen = ref(false)
const settingsOpen = ref(false)
const themeTrigger = ref<{ $el: HTMLButtonElement } | null>(null)
function openSettings() {
  themeMenuOpen.value = false
  void nextTick(() => {
    settingsOpen.value = true
  })
}
function settingsClosed() {
  void nextTick(() => themeTrigger.value?.$el.focus({ preventScroll: true }))
}

function resetRainSettings() {
  Object.assign(rainSettings, rainDefaults)
}

watch(
  () => ({ ...rainSettings }),
  (value) => {
    savePreference('mmc-matrix-rain-speed', String(value.speed))
    savePreference('mmc-matrix-rain-brightness', String(value.brightness))
    savePreference('mmc-matrix-rain-density', String(value.density))
    savePreference('mmc-matrix-rain-character-speed', String(value.characterSpeed))
    emit('matrix-rain-settings-change', value)
  },
  { immediate: true },
)

watch(
  matrixRain,
  (value) => {
    savePreference('mmc-matrix-rain', String(value))
    emit('matrix-rain-change', value)
  },
  { immediate: true },
)

watch(
  language,
  (value) => {
    document.documentElement.lang = value
    document.title = t('title')
    savePreference('mmc-language', value)
  },
  { immediate: true },
)

watch(
  theme,
  (value, previous) => {
    const root = document.documentElement
    if (previous !== undefined && value !== previous) {
      clearTimeout(themeTransitionTimer)
      root.dataset.themeChanging = ''
      const duration =
        Number.parseFloat(getComputedStyle(root).getPropertyValue('--theme-color-duration')) || 300
      // Let the shared color blend settle before restoring hover transitions.
      themeTransitionTimer = setTimeout(() => {
        delete root.dataset.themeChanging
      }, duration + 50)
    }
    root.dataset.theme = value
    emit('theme-change', value)
    savePreference('mmc-theme', value)
  },
  { immediate: true },
)
</script>

<template>
  <header class="top-bar">
    <div class="top-bar-brand">
      <ToolbarTooltip v-slot="{ describedby }" :text="t('homeTooltip')" class="brand-tooltip">
        <RouterLink class="brand" :to="{ name: 'home' }" :aria-describedby="describedby">
          <img
            :src="brandIcon"
            class="brand-icon"
            width="32"
            height="32"
            alt=""
            aria-hidden="true"
          />
          <span>{{ t('title') }}</span>
        </RouterLink>
      </ToolbarTooltip>
      <span class="toolbar-divider" aria-hidden="true" />
      <VersionHistoryDialog />
      <span class="toolbar-divider" aria-hidden="true" />
      <span class="demo-notice">{{ t('demo.notice') }}</span>
    </div>

    <div class="settings" role="group" :aria-label="t('settings')">
      <LoanListDialog />
      <WishlistDialog />
      <span class="toolbar-divider" aria-hidden="true" />
      <ToolbarTooltip v-slot="{ describedby }" text="Github">
        <a
          class="toolbar-button toolbar-icon-button"
          href="https://github.com/Stripax/MyMediaCollection"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Github"
          :aria-describedby="describedby"
        >
          <ToolbarIcon name="github" />
        </a>
      </ToolbarTooltip>
      <LanguageSelector />
      <Menu.Root
        v-model:open="themeMenuOpen"
        :positioning="{ placement: 'bottom-end', gutter: 8 }"
        lazy-mount
      >
        <ToolbarTooltip v-slot="{ describedby }" :text="t('topBar.themesAndInfo')">
          <Menu.Trigger
            ref="themeTrigger"
            class="toolbar-button toolbar-icon-button theme-trigger"
            :aria-label="t('topBar.themesAndInfo')"
            :aria-describedby="describedby"
          >
            <ToolbarIcon name="settings" />
          </Menu.Trigger>
        </ToolbarTooltip>
        <Teleport to="body">
          <Menu.Positioner class="language-positioner">
            <Menu.Content class="language-menu theme-menu" :aria-label="t('topBar.themes')">
              <Menu.RadioItemGroup v-model="theme">
                <Menu.ItemGroupLabel class="language-menu-label">{{
                  t('topBar.themes')
                }}</Menu.ItemGroupLabel>
                <Menu.Separator class="language-menu-separator" />
                <Menu.RadioItem value="light" class="language-menu-item">
                  <ToolbarIcon name="sun" />
                  <Menu.ItemText>{{ t('topBar.lightMode') }}</Menu.ItemText>
                  <ThemePreview theme="light" />
                </Menu.RadioItem>
                <Menu.RadioItem value="dark" class="language-menu-item">
                  <ToolbarIcon name="moon" />
                  <Menu.ItemText>{{ t('darkMode') }}</Menu.ItemText>
                  <ThemePreview theme="dark" />
                </Menu.RadioItem>
                <Menu.RadioItem value="black" class="language-menu-item">
                  <ToolbarIcon name="terminal" />
                  <Menu.ItemText>{{ t('topBar.blackMode') }}</Menu.ItemText>
                  <ThemePreview theme="black" />
                </Menu.RadioItem>
              </Menu.RadioItemGroup>
              <Menu.Separator class="language-menu-separator" />
              <Menu.Item
                value="settings"
                class="language-menu-item app-settings-menu-item"
                @select="openSettings"
                ><ToolbarIcon name="settings" /><Menu.ItemText>{{
                  t('appSettings.title')
                }}</Menu.ItemText></Menu.Item
              >
            </Menu.Content>
          </Menu.Positioner>
        </Teleport>
      </Menu.Root>
      <AppSettingsDialog
        v-model:open="settingsOpen"
        v-model:matrix-rain="matrixRain"
        :theme="theme"
        :rain-settings="rainSettings"
        @update:rain-settings="Object.assign(rainSettings, $event)"
        @reset-rain="resetRainSettings"
        @closed="settingsClosed"
      />
      <span class="toolbar-divider" aria-hidden="true" />
      <ToolbarTooltip
        v-slot="{ describedby }"
        :text="t('topBar.loginUnavailable')"
        class="login-tooltip"
      >
        <button
          type="button"
          class="login-button"
          aria-disabled="true"
          :aria-describedby="describedby"
        >
          {{ t('topBar.login') }}
          <ToolbarIcon name="login" />
        </button>
      </ToolbarTooltip>
    </div>
  </header>
</template>

<style src="../style/top-bar.css"></style>
