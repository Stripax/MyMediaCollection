<script setup lang="ts">
import { onBeforeUnmount, onMounted, onUpdated, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import '../style/collection-tags.css'

const { t } = useI18n({ useScope: 'global' })
const viewport = ref<HTMLElement | null>(null)
const dragging = ref(false)
const hiddenLeft = ref(false)
const hiddenRight = ref(false)
let resizeObserver: ResizeObserver | undefined
function updateEdges() {
  const element = viewport.value
  if (!element) return
  hiddenLeft.value = element.scrollLeft > 1
  hiddenRight.value = element.scrollWidth - element.clientWidth - element.scrollLeft > 1
}
let pointer: number | null = null
let originX = 0
let originScroll = 0
let target = 0
let frame = 0
let suppressClick = false
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
function stopAnimation() {
  cancelAnimationFrame(frame)
  frame = 0
}
function animate() {
  const element = viewport.value
  if (!element) return
  target = Math.max(0, Math.min(target, element.scrollWidth - element.clientWidth))
  const distance = target - element.scrollLeft
  element.scrollLeft += distance * 0.3
  updateEdges()
  if (Math.abs(distance) > 0.5) frame = requestAnimationFrame(animate)
  else {
    element.scrollLeft = target
    updateEdges()
    frame = 0
  }
}
function moveTo(value: number) {
  const element = viewport.value
  if (!element) return
  target = Math.max(0, Math.min(value, element.scrollWidth - element.clientWidth))
  if (reducedMotion()) {
    element.scrollLeft = target
    updateEdges()
  } else if (!frame) frame = requestAnimationFrame(animate)
}
function start(event: PointerEvent) {
  if (event.pointerType !== 'mouse' || event.button !== 0 || !viewport.value) return
  stopAnimation()
  suppressClick = false
  if (viewport.value.scrollWidth <= viewport.value.clientWidth) return
  pointer = event.pointerId
  originX = event.clientX
  originScroll = viewport.value.scrollLeft
}
function move(event: PointerEvent) {
  if (event.pointerId !== pointer || !viewport.value) return
  if (event.buttons !== 1) {
    end(event)
    return
  }
  const distance = event.clientX - originX
  if (!dragging.value && Math.abs(distance) < 5) return
  if (!dragging.value) {
    dragging.value = true
    suppressClick = true
    viewport.value.setPointerCapture(event.pointerId)
  }
  event.preventDefault()
  moveTo(originScroll - distance)
}
function end(event: PointerEvent) {
  if (event.pointerId !== pointer) return
  pointer = null
  dragging.value = false
  if (viewport.value?.hasPointerCapture(event.pointerId))
    viewport.value.releasePointerCapture(event.pointerId)
}
function click(event: MouseEvent) {
  if (!suppressClick || event.detail === 0) return
  event.preventDefault()
  event.stopPropagation()
}
function keydown(event: KeyboardEvent) {
  const element = viewport.value
  if (!element || event.target !== element) return
  if (event.key === 'ArrowRight') moveTo((frame ? target : element.scrollLeft) + 120)
  else if (event.key === 'ArrowLeft') moveTo((frame ? target : element.scrollLeft) - 120)
  else if (event.key === 'Home') moveTo(0)
  else if (event.key === 'End') moveTo(element.scrollWidth)
  else return
  event.preventDefault()
}
onMounted(() => {
  updateEdges()
  if (typeof ResizeObserver !== 'undefined' && viewport.value) {
    resizeObserver = new ResizeObserver(updateEdges)
    resizeObserver.observe(viewport.value)
    if (viewport.value.firstElementChild) resizeObserver.observe(viewport.value.firstElementChild)
  }
  window.addEventListener('resize', updateEdges)
})
onUpdated(updateEdges)
onBeforeUnmount(() => {
  stopAnimation()
  resizeObserver?.disconnect()
  window.removeEventListener('resize', updateEdges)
})
</script>

<template>
  <div
    ref="viewport"
    class="collection-tag-scroller"
    :class="{
      'collection-tags-dragging': dragging,
      'collection-tags-hidden-left': hiddenLeft,
      'collection-tags-hidden-right': hiddenRight,
    }"
    role="group"
    :aria-label="t('collection.browseTags')"
    tabindex="0"
    @pointerdown="start"
    @pointermove="move"
    @pointerup="end"
    @pointercancel="end"
    @lostpointercapture="end"
    @click.capture="click"
    @dragstart.prevent
    @wheel.passive="stopAnimation"
    @touchstart.passive="stopAnimation"
    @scroll.passive="updateEdges"
    @keydown="keydown"
  >
    <div class="collection-tag-track"><slot /></div>
  </div>
</template>
