<script setup lang="ts">
import { apiRequest } from '../demo/transport'
import { Dialog } from '@ark-ui/vue/dialog'
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import SelectControl from './SelectControl.vue'
import {
  mediaCategories,
  mediaFormats,
  musicFormats,
  bookFormats,
  boardGameFormats,
  gamePlatforms,
  otherOption,
} from '../models/collection'
import { readCollectionDefaults } from '../models/collectionDefaults'
import { wishCover, wishlistErrorKey, type WishlistEntry } from '../models/wishlist'
import { useSnackbar, snackbarElements } from '../composables/useSnackbar'
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ entry?: WishlistEntry | null }>()
const emit = defineEmits<{ saved: [] }>()
const { t } = useI18n({ useScope: 'global' })
const { show } = useSnackbar()
const saving = ref(false),
  error = ref('')
const form = reactive({
  name: '',
  mediaType: 1,
  mediaFormat: 1,
  platform: '' as number | '',
  info: '',
})
watch(open, (value) => {
  if (!value) return
  const d = readCollectionDefaults()
  Object.assign(
    form,
    { name: '', mediaType: 1, mediaFormat: d.mediaFormat, platform: d.gamePlatform, info: '' },
    props.entry ?? {},
  )
  error.value = ''
})
watch(
  () => form.mediaType,
  (value, old) => {
    if (value === old) return
    const d = readCollectionDefaults()
    if (!formats.value.some((option) => option.value === form.mediaFormat))
      form.mediaFormat =
        value === 6
          ? (d.bookFormat ?? 11)
          : value === 5
            ? (d.musicFormat ?? 7)
            : value === 4
              ? d.boardGameFormat
              : d.mediaFormat
  },
)
const formats = computed(() =>
  form.mediaType === 6
    ? bookFormats
    : form.mediaType === 5
      ? musicFormats
      : form.mediaType === 4
        ? boardGameFormats
        : mediaFormats,
)
function label(option: { value: number; label: string }) {
  if (form.mediaType === 6) return t(option.label)
  if (form.mediaType === 5 && option.value !== otherOption)
    return t(`music.formats.${option.value}`)
  return form.mediaType === 4
    ? t(option.label)
    : option.value === otherOption
      ? t('common.other')
      : option.label
}
async function save() {
  if (saving.value || !form.name.trim() || (form.mediaType === 3 && form.platform === '')) return
  saving.value = true
  error.value = ''
  try {
    const response = await apiRequest(`/api/wishlist${props.entry ? '/' + props.entry.id : ''}`, {
      method: props.entry ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: form.name.trim(),
        mediaType: form.mediaType,
        mediaFormat: form.mediaType === 3 ? null : form.mediaFormat,
        platform: form.mediaType === 3 ? form.platform : null,
        info: form.info,
        source: props.entry?.source ?? null,
        metadata: props.entry?.metadata ?? null,
      }),
    })
    if (!response.ok) {
      error.value = await wishlistErrorKey(response)
      show(error.value, error.value === 'wishlist.alreadyOwned' ? 'warning' : 'error')
      return
    }
    const saved = await response.json()
    show(props.entry ? 'wishlist.updated' : 'wishlist.saved', 'success', { name: form.name.trim() })
    if (saved.alreadyInCollection)
      show('wishlist.ownedOtherVersion', 'warning', { name: form.name.trim() })
    open.value = false
    emit('saved')
  } catch {
    error.value = 'wishlist.error'
    show('wishlist.error', 'error')
  } finally {
    saving.value = false
  }
}
</script>
<template>
  <Dialog.Root
    v-model:open="open"
    :persistent-elements="snackbarElements()"
    :close-on-escape="!saving"
    :close-on-interact-outside="!saving"
    lazy-mount
  >
    <Teleport to="body"
      ><Transition name="item-modal"
        ><div v-if="open" class="item-dialog-layer">
          <Dialog.Backdrop class="item-dialog-backdrop" :hidden="false" /><Dialog.Positioner
            class="item-dialog-positioner"
            ><Dialog.Content class="item-dialog wishlist-item-dialog" :hidden="false">
              <Dialog.Title class="item-dialog-title">{{
                t(entry ? 'wishlist.edit' : 'wishlist.addManual')
              }}</Dialog.Title>
              <Dialog.Description class="item-dialog-description">{{
                t('wishlist.itemDescription')
              }}</Dialog.Description>
              <form class="item-form" autocomplete="off" @submit.prevent="save">
                <fieldset class="item-form-fields" :disabled="saving">
                  <label class="item-form-field"
                    ><span>{{ t('itemForm.category') }}</span
                    ><SelectControl
                      ><select
                        v-model.number="form.mediaType"
                        name="WishCategory"
                        :disabled="!!entry?.source"
                      >
                        <option
                          v-for="category in mediaCategories"
                          :key="category.value"
                          :value="category.value"
                        >
                          {{ t(category.label) }}
                        </option>
                      </select></SelectControl
                    ></label
                  >
                  <img
                    v-if="entry && wishCover(entry)"
                    :src="wishCover(entry)!"
                    :alt="entry.name"
                    class="wishlist-edit-cover"
                  />
                  <label class="item-form-field"
                    ><span>{{ t('itemForm.name') }}</span
                    ><input v-model="form.name" name="WishName" maxlength="300" required
                  /></label>
                  <label v-if="form.mediaType === 3" class="item-form-field"
                    ><span>{{ t('itemForm.platform') }}</span
                    ><SelectControl
                      ><select v-model="form.platform" name="WishPlatform" required>
                        <option value="" disabled>{{ t('itemForm.choosePlatform') }}</option>
                        <option
                          v-for="option in gamePlatforms"
                          :key="option.value"
                          :value="option.value"
                        >
                          {{ option.value === otherOption ? t('common.other') : option.label }}
                        </option>
                      </select></SelectControl
                    ></label
                  >
                  <label v-else class="item-form-field"
                    ><span>{{ t('itemForm.mediaFormat') }}</span
                    ><SelectControl
                      ><select v-model="form.mediaFormat" name="WishFormat">
                        <option v-for="option in formats" :key="option.value" :value="option.value">
                          {{ label(option) }}
                        </option>
                      </select></SelectControl
                    ></label
                  >
                  <label class="item-form-field"
                    ><span>{{ t('itemForm.info') }}</span
                    ><textarea v-model="form.info" name="WishInfo" rows="3" maxlength="10000" />
                  </label>
                </fieldset>
                <p v-if="error" role="alert">{{ t(error) }}</p>
                <div class="item-dialog-actions">
                  <Dialog.CloseTrigger
                    type="button"
                    class="item-dialog-cancel"
                    :disabled="saving"
                    >{{ t('itemForm.close') }}</Dialog.CloseTrigger
                  ><button type="submit" class="item-dialog-primary" :disabled="saving">
                    {{ t(entry ? 'itemForm.saveChanges' : 'itemForm.add') }}
                  </button>
                </div>
              </form>
            </Dialog.Content></Dialog.Positioner
          >
        </div></Transition
      ></Teleport
    >
  </Dialog.Root>
</template>
