<script setup lang="ts">
import { ref, watch } from 'vue'
import { Dialog } from '@ark-ui/vue/dialog'
import { useI18n } from 'vue-i18n'
import { snackbarElements } from '../composables/useSnackbar'

const emit = defineEmits<{ confirm: []; 'open-change': [open: boolean] }>()
const { t } = useI18n({ useScope: 'global' })
const open = ref(false)
watch(open, (value) => emit('open-change', value), { flush: 'sync' })
const cancel = ref<{ $el: HTMLButtonElement } | null>(null)
function confirm() {
  emit('confirm')
  open.value = false
}
</script>

<template>
  <Dialog.Root
    v-model:open="open"
    :persistent-elements="snackbarElements()"
    :initial-focus-el="() => cancel?.$el ?? null"
    role="alertdialog"
    :close-on-interact-outside="true"
    lazy-mount
  >
    <Dialog.Trigger type="button" class="matrix-rain-reset">{{
      t('topBar.matrixRainReset')
    }}</Dialog.Trigger>
    <Teleport to="body">
      <Transition name="item-modal">
        <div v-if="open" class="item-dialog-layer settings-reset-layer">
          <Dialog.Backdrop class="item-dialog-backdrop settings-reset-backdrop" :hidden="false" />
          <Dialog.Positioner class="item-dialog-positioner">
            <Dialog.Content class="item-dialog settings-reset-dialog" :hidden="false">
              <Dialog.Title class="item-dialog-title">{{
                t('appSettings.resetTitle')
              }}</Dialog.Title>
              <Dialog.Description class="item-dialog-description">{{
                t('appSettings.resetDescription')
              }}</Dialog.Description>
              <div class="item-dialog-actions">
                <Dialog.CloseTrigger ref="cancel" type="button" class="item-dialog-cancel">{{
                  t('collection.cancel')
                }}</Dialog.CloseTrigger>
                <button
                  type="button"
                  class="positive-button settings-reset-confirm"
                  @click="confirm"
                >
                  {{ t('topBar.matrixRainReset') }}
                </button>
              </div>
            </Dialog.Content>
          </Dialog.Positioner>
        </div>
      </Transition>
    </Teleport>
  </Dialog.Root>
</template>
