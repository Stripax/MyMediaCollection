<script setup lang="ts">
import { Dialog } from '@ark-ui/vue/dialog'
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { snackbarElements, useSnackbar } from '../composables/useSnackbar'
import {
  readCollectionDefaults,
  resetCollectionDefaults,
  saveCollectionDefaults,
} from '../models/collectionDefaults'
import { useItemNameLanguage } from '../composables/useItemNameLanguage'
import { useItemDescriptionLanguage } from '../composables/useItemDescriptionLanguage'
import { useTagSettings } from '../composables/useTagSettings'
import {
  musicFormats,
  bookFormats,
  mediaFormats,
  gamePlatforms,
  boardGameFormats,
  otherOption,
} from '../models/collection'
import SelectControl from './SelectControl.vue'
import SettingsHelp from './SettingsHelp.vue'
import SettingsResetDialog from './SettingsResetDialog.vue'
import SettingsSection from './SettingsSection.vue'
import '../style/collection-item-dialog.css'
import '../style/app-settings.css'

const open = defineModel<boolean>('open', { required: true })
const matrixRain = defineModel<boolean>('matrixRain', { required: true })
const props = defineProps<{
  theme: string
  rainSettings: { speed: number; brightness: number; density: number; characterSpeed: number }
}>()
const emit = defineEmits<{
  'update:rainSettings': [settings: typeof props.rainSettings]
  'reset-rain': []
  closed: []
}>()
const { t } = useI18n({ useScope: 'global' })
const { show } = useSnackbar()
const resetConfirmationOpen = ref(false)
const settingsContent = ref<{ $el: HTMLElement } | null>(null)
const defaults = reactive(readCollectionDefaults())
const nameLanguage = useItemNameLanguage()
const descriptionLanguage = useItemDescriptionLanguage()
const { genreLimit, artistLimit } = useTagSettings()
const genreCount = computed({
  get: () => (typeof genreLimit.value === 'number' ? genreLimit.value : 3),
  set: (value: number) => {
    genreLimit.value = value
  },
})
const genreMode = computed({
  get: () => (genreLimit.value === 'all' ? 'all' : 'limited'),
  set: (value: 'all' | 'limited') => {
    genreLimit.value = value === 'all' ? 'all' : 3
  },
})
const artistMode = computed({
  get: () => (typeof artistLimit.value === 'number' ? 'limited' : artistLimit.value),
  set: (value: 'limited' | 'all' | 'release') => {
    artistLimit.value = value === 'limited' ? 3 : value
  },
})
const artistCount = computed({
  get: () => (typeof artistLimit.value === 'number' ? artistLimit.value : 3),
  set: (value: number) => {
    artistLimit.value = value
  },
})
watch(open, (value) => {
  if (value) Object.assign(defaults, readCollectionDefaults())
})
watch(() => ({ ...defaults }), saveCollectionDefaults)
function label(option: { value: number; label: string }) {
  if (option.label.startsWith('books.')) return t(option.label)
  return [7, 8, 9, 10].includes(option.value) &&
    musicFormats.some((entry) => entry.label === option.label)
    ? t(`music.formats.${option.value}`)
    : option.value === otherOption
      ? t('common.other')
      : option.label
}
function updateRain(field: keyof typeof props.rainSettings, event: Event) {
  emit('update:rainSettings', {
    ...props.rainSettings,
    [field]: Number((event.target as HTMLInputElement).value),
  })
}
function resetSettings() {
  Object.assign(defaults, resetCollectionDefaults())
  nameLanguage.value = 'auto'
  descriptionLanguage.value = 'auto'
  genreLimit.value = 3
  artistLimit.value = 'release'
  matrixRain.value = true
  emit('reset-rain')
  show('appSettings.resetSuccess', 'success')
}
</script>
<template>
  <Dialog.Root
    v-model:open="open"
    :initial-focus-el="() => settingsContent?.$el ?? null"
    :persistent-elements="snackbarElements()"
    :close-on-interact-outside="!resetConfirmationOpen"
    :close-on-escape="!resetConfirmationOpen"
    lazy-mount
  >
    <Teleport to="body">
      <Transition name="item-modal" @after-leave="emit('closed')">
        <div v-show="open" class="item-dialog-layer" :inert="!open" :aria-hidden="!open">
          <Dialog.Backdrop class="item-dialog-backdrop" :hidden="false" />
          <Dialog.Positioner class="item-dialog-positioner">
            <Dialog.Content
              ref="settingsContent"
              class="item-dialog app-settings-dialog"
              :hidden="false"
            >
              <Dialog.Title class="item-dialog-title">{{ t('appSettings.title') }}</Dialog.Title>
              <Dialog.Description class="item-dialog-description">{{
                t('appSettings.savedAutomatically')
              }}</Dialog.Description>
              <SettingsSection :title="t('appSettings.itemLanguages')">
                <div class="item-form-fields app-settings-defaults">
                  <label class="item-form-field">
                    <span class="app-settings-label"
                      >{{ t('appSettings.nameLanguage')
                      }}<SettingsHelp :text="t('appSettings.nameLanguageHelp')"
                    /></span>
                    <SelectControl>
                      <select v-model="nameLanguage" name="ItemNameLanguage">
                        <option value="auto">{{ t('appSettings.nameLanguageAuto') }}</option>
                        <option value="fi">{{ t('appSettings.nameLanguageFinnish') }}</option>
                        <option value="en">{{ t('appSettings.nameLanguageEnglish') }}</option>
                      </select>
                    </SelectControl>
                  </label>
                  <label class="item-form-field">
                    <span class="app-settings-label"
                      >{{ t('appSettings.descriptionLanguage')
                      }}<SettingsHelp :text="t('appSettings.descriptionLanguageHelp')"
                    /></span>
                    <SelectControl>
                      <select v-model="descriptionLanguage" name="ItemDescriptionLanguage">
                        <option value="auto">{{ t('appSettings.nameLanguageAuto') }}</option>
                        <option value="fi">{{ t('appSettings.nameLanguageFinnish') }}</option>
                        <option value="en">{{ t('appSettings.nameLanguageEnglish') }}</option>
                      </select>
                    </SelectControl>
                  </label>
                </div>
              </SettingsSection>
              <hr class="language-menu-separator" />
              <SettingsSection :title="t('appSettings.tags')" :help="t('appSettings.tagsHelp')">
                <div class="item-form-fields app-settings-defaults">
                  <label class="item-form-field"
                    ><span>{{ t('appSettings.genreTags') }}</span>
                    <SelectControl>
                      <select v-model="genreMode" name="GenreTagMode">
                        <option value="all">{{ t('appSettings.allGenres') }}</option>
                        <option value="limited">{{ t('appSettings.limitGenres') }}</option>
                      </select>
                    </SelectControl>
                  </label>
                  <label class="item-form-field"
                    ><span>{{ t('appSettings.artistTags') }}</span
                    ><SelectControl>
                      <select v-model="artistMode" name="ArtistTagMode">
                        <option value="release">{{ t('appSettings.allReleaseArtists') }}</option>
                        <option value="all">{{ t('appSettings.allArtists') }}</option>
                        <option value="limited">{{ t('appSettings.limitArtists') }}</option>
                      </select>
                    </SelectControl></label
                  >
                </div>
                <div class="app-settings-defaults app-settings-counts">
                  <Transition
                    name="settings-count"
                    @before-enter="(element) => element.removeAttribute('inert')"
                    @before-leave="(element) => element.setAttribute('inert', '')"
                  >
                    <div v-if="genreMode === 'limited'" class="app-settings-count-field">
                      <div class="app-settings-count-clip">
                        <label class="item-form-field">
                          <span>{{ t('appSettings.genreTagCount') }}</span>
                          <input
                            v-model.number="genreCount"
                            type="number"
                            name="GenreTagCount"
                            min="0"
                            step="1"
                          />
                        </label>
                      </div>
                    </div>
                  </Transition>
                  <Transition
                    name="settings-count"
                    @before-enter="(element) => element.removeAttribute('inert')"
                    @before-leave="(element) => element.setAttribute('inert', '')"
                  >
                    <div
                      v-if="artistMode === 'limited'"
                      class="app-settings-count-field app-settings-artist-count"
                    >
                      <div class="app-settings-count-clip">
                        <label class="item-form-field">
                          <span>{{ t('appSettings.artistTagCount') }}</span>
                          <input
                            v-model.number="artistCount"
                            type="number"
                            name="ArtistTagCount"
                            min="0"
                            step="1"
                          />
                        </label>
                      </div>
                    </div>
                  </Transition>
                </div>
              </SettingsSection>
              <hr class="language-menu-separator" />
              <SettingsSection :title="t('appSettings.additionDefaults')">
                <div class="item-form-fields app-settings-defaults">
                  <label class="item-form-field"
                    ><span>{{ t('appSettings.defaultMediaFormat') }}</span>
                    <SelectControl
                      ><select v-model="defaults.mediaFormat" name="DefaultMediaFormat">
                        <option
                          v-for="option in mediaFormats"
                          :key="option.value"
                          :value="option.value"
                        >
                          {{ label(option) }}
                        </option>
                      </select></SelectControl
                    >
                  </label>
                  <label class="item-form-field"
                    ><span>{{ t('appSettings.defaultGamePlatform') }}</span>
                    <SelectControl
                      ><select v-model="defaults.gamePlatform" name="DefaultGamePlatform">
                        <option value="">{{ t('appSettings.noDefault') }}</option>
                        <option
                          v-for="option in gamePlatforms"
                          :key="option.value"
                          :value="option.value"
                        >
                          {{ label(option) }}
                        </option>
                      </select></SelectControl
                    >
                  </label>
                  <label class="item-form-field"
                    ><span>{{ t('appSettings.defaultGameCopyType') }}</span>
                    <SelectControl>
                      <select v-model="defaults.isPhysical" name="DefaultGameCopyType">
                        <option :value="false">{{ t('collection.digitalCopy') }}</option>
                        <option :value="true">{{ t('collection.physicalCopy') }}</option>
                      </select>
                    </SelectControl>
                  </label>
                  <label class="item-form-field"
                    ><span>{{ t('appSettings.defaultBoardGameFormat') }}</span>
                    <SelectControl
                      ><select v-model="defaults.boardGameFormat" name="DefaultBoardGameFormat">
                        <option
                          v-for="option in boardGameFormats"
                          :key="option.value"
                          :value="option.value"
                        >
                          {{ t(option.label) }}
                        </option>
                      </select></SelectControl
                    >
                  </label>
                  <label class="item-form-field"
                    ><span>{{ t('appSettings.defaultMusicFormat') }}</span
                    ><SelectControl
                      ><select v-model="defaults.musicFormat" name="DefaultMusicFormat">
                        <option
                          v-for="option in musicFormats"
                          :key="option.value"
                          :value="option.value"
                        >
                          {{ label(option) }}
                        </option>
                      </select></SelectControl
                    ></label
                  >
                  <label class="item-form-field"
                    ><span>{{ t('appSettings.defaultBookFormat') }}</span
                    ><SelectControl
                      ><select v-model="defaults.bookFormat" name="DefaultBookFormat">
                        <option
                          v-for="option in bookFormats"
                          :key="option.value"
                          :value="option.value"
                        >
                          {{ t(option.label) }}
                        </option>
                      </select></SelectControl
                    ></label
                  >
                </div>
              </SettingsSection>
              <hr class="language-menu-separator" />
              <SettingsSection v-if="theme === 'black'" :title="t('topBar.matrixRainSettings')">
                <button
                  type="button"
                  class="matrix-rain-toggle app-settings-rain-toggle"
                  role="switch"
                  :aria-checked="matrixRain"
                  @click="matrixRain = !matrixRain"
                >
                  <span>{{ t('topBar.matrixRain') }}</span
                  ><span class="matrix-rain-switch" aria-hidden="true" />
                </button>
                <Transition
                  name="matrix-settings"
                  @before-enter="(element) => element.removeAttribute('inert')"
                  @before-leave="(element) => element.setAttribute('inert', '')"
                >
                  <div v-if="matrixRain" class="matrix-settings-panel">
                    <div class="matrix-settings-clip">
                      <fieldset class="matrix-rain-settings">
                        <legend class="app-settings-visually-hidden">
                          {{ t('topBar.matrixRainSettings') }}
                        </legend>
                        <label class="matrix-rain-setting"
                          ><span
                            >{{ t('topBar.matrixRainSpeed')
                            }}<output>{{ rainSettings.speed }} %</output></span
                          ><input
                            :value="rainSettings.speed"
                            name="MatrixRainSpeed"
                            type="range"
                            min="25"
                            max="200"
                            step="5"
                            @input="updateRain('speed', $event)"
                        /></label>
                        <label class="matrix-rain-setting"
                          ><span
                            >{{ t('topBar.matrixRainBrightness')
                            }}<output>{{ rainSettings.brightness }} %</output></span
                          ><input
                            :value="rainSettings.brightness"
                            name="MatrixRainBrightness"
                            type="range"
                            min="10"
                            max="100"
                            step="5"
                            @input="updateRain('brightness', $event)"
                        /></label>
                        <label class="matrix-rain-setting"
                          ><span
                            >{{ t('topBar.matrixRainDensity')
                            }}<output>{{ rainSettings.density }} %</output></span
                          ><input
                            :value="rainSettings.density"
                            name="MatrixRainDensity"
                            type="range"
                            min="0"
                            max="300"
                            step="25"
                            @input="updateRain('density', $event)"
                        /></label>
                        <label class="matrix-rain-setting">
                          <span
                            >{{ t('topBar.matrixRainCharacterSpeed')
                            }}<output>{{ rainSettings.characterSpeed }} %</output></span
                          >
                          <input
                            :value="rainSettings.characterSpeed"
                            name="MatrixRainCharacterSpeed"
                            type="range"
                            min="0"
                            max="100"
                            step="5"
                            @input="updateRain('characterSpeed', $event)"
                          />
                        </label>
                      </fieldset>
                    </div>
                  </div>
                </Transition>
              </SettingsSection>
              <p v-else class="app-settings-rain-hint">{{ t('appSettings.rainHint') }}</p>
              <div class="item-dialog-actions">
                <SettingsResetDialog
                  @confirm="resetSettings"
                  @open-change="resetConfirmationOpen = $event"
                />
                <Dialog.CloseTrigger type="button" class="item-dialog-cancel">{{
                  t('appSettings.close')
                }}</Dialog.CloseTrigger>
              </div>
            </Dialog.Content>
          </Dialog.Positioner>
        </div>
      </Transition>
    </Teleport>
  </Dialog.Root>
</template>
