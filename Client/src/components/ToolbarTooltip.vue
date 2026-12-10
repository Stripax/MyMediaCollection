<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useId } from 'vue'

const props = defineProps<{ text: string; disabled?: boolean; portal?: boolean }>()
const id = useId()
const visible = ref(false)
const host = ref<HTMLElement | null>(null)
const position = ref<Record<string, string>>({})
function show() {
  if (props.portal && host.value) {
    const rect = host.value.getBoundingClientRect()
    const width = Math.min(320, window.innerWidth - 32)
    position.value = {
      position: 'fixed',
      top: 'auto',
      bottom: `${window.innerHeight - rect.top + 8}px`,
      left: `${Math.max(16, Math.min(rect.left, window.innerWidth - width - 16))}px`,
      transform: 'none',
      maxWidth: `${width}px`,
      whiteSpace: 'normal',
      zIndex: '1000',
    }
  }
  visible.value = !props.disabled
}
function hideOnScroll() {
  if (props.portal) visible.value = false
}
onMounted(() => {
  if (!props.portal) return
  window.addEventListener('scroll', hideOnScroll, true)
  window.addEventListener('resize', hideOnScroll)
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', hideOnScroll, true)
  window.removeEventListener('resize', hideOnScroll)
})
</script>

<template>
  <span
    ref="host"
    class="toolbar-tooltip"
    @mouseenter="show"
    @mouseleave="visible = false"
    @keydown.esc="visible = false"
    @click="visible = false"
  >
    <slot :describedby="visible ? id : undefined" />
    <Teleport to="body" :disabled="!portal">
      <Transition name="toolbar-tooltip">
        <span
          v-if="visible"
          :id="id"
          class="toolbar-tooltip-content"
          :style="portal ? position : undefined"
          role="tooltip"
        >
          {{ text }}
        </span>
      </Transition>
    </Teleport>
  </span>
</template>
