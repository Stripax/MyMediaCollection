<script setup lang="ts">
import { Dialog } from '@ark-ui/vue/dialog'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import ToolbarTooltip from './ToolbarTooltip.vue'
import '../style/cover-preview.css'

const props = defineProps<{ src: string; name: string }>()
const { t } = useI18n({ useScope: 'global' })
const open = ref(false)
const originalSizeFailed = ref(false)
const failed = ref(false)
const enlargedSource = computed(() => {
  if (originalSizeFailed.value) return props.src
  try {
    const url = new URL(props.src)
    if (url.hostname === 'image.tmdb.org')
      url.pathname = url.pathname.replace(/\/t\/p\/w\d+\//, '/t/p/original/')
    if (url.hostname === 'images.igdb.com')
      url.pathname = url.pathname.replace(/\/t_[^/]+\//, '/t_1080p/')
    return url.href
  } catch {
    return props.src
  }
})
watch([open, () => props.src], () => {
  originalSizeFailed.value = false
  failed.value = false
})
function imageFailed() {
  if (enlargedSource.value !== props.src) originalSizeFailed.value = true
  else failed.value = true
}
</script>
<template>
  <div class="cover-preview">
    <slot />
    <Dialog.Root v-model:open="open" lazy-mount>
      <ToolbarTooltip v-slot="{ describedby }" :text="t('coverPreview.tooltip')" portal>
        <Dialog.Trigger type="button" class="cover-preview-trigger" :aria-describedby="describedby">
          {{ t('coverPreview.open') }}
        </Dialog.Trigger>
      </ToolbarTooltip>
      <Teleport to="body">
        <Transition name="item-modal">
          <div v-if="open" class="item-dialog-layer cover-viewer-layer">
            <Dialog.Backdrop class="item-dialog-backdrop cover-viewer-backdrop" :hidden="false" />
            <Dialog.Positioner class="item-dialog-positioner cover-viewer-positioner">
              <Dialog.Content class="item-dialog cover-viewer" :hidden="false">
                <Dialog.Title class="item-dialog-title">{{
                  name || t('coverPreview.title')
                }}</Dialog.Title>
                <Dialog.Description class="cover-viewer-description">{{
                  t('coverPreview.description')
                }}</Dialog.Description>
                <p v-if="failed" role="alert">{{ t('coverPreview.error') }}</p>
                <img
                  v-else
                  :src="enlargedSource"
                  :alt="name"
                  class="cover-viewer-image"
                  @error="imageFailed"
                />
                <div class="item-dialog-actions">
                  <Dialog.CloseTrigger type="button" class="item-dialog-cancel">{{
                    t('catalogGroups.close')
                  }}</Dialog.CloseTrigger>
                </div>
              </Dialog.Content>
            </Dialog.Positioner>
          </div>
        </Transition>
      </Teleport>
    </Dialog.Root>
  </div>
</template>
