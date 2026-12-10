<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{ speed?: number; brightness?: number; density?: number; characterSpeed?: number }>(),
  {
    speed: 100,
    brightness: 55,
    density: 100,
    characterSpeed: 50,
  },
)
const alphabet =
  '0123456789アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲンガギグゲ'
const columns = ref(
  Array.from({ length: 144 }, () => {
    const length = 30 + Math.floor(Math.random() * 40)
    return {
      text: Array.from(
        { length },
        () => alphabet[Math.floor(Math.random() * alphabet.length)],
      ).join('\n'),
      style: {
        '--rain-duration': `${14 + Math.random() * 18}s`,
        animationDelay: `${-Math.random() * 32}s`,
        opacity: 0.35 + Math.random() * 0.65,
      },
    }
  }),
)
const visibleColumns = computed(() =>
  columns.value.slice(0, Math.round((48 * props.density) / 100)),
)
let timer: ReturnType<typeof setInterval> | undefined
let reducedMotion: MediaQueryList | undefined
let mounted = false

function changeCharacters() {
  for (const column of visibleColumns.value) {
    const characters = column.text.split('\n')
    const count = 2 + Math.floor(Math.random() * 4)
    for (let change = 0; change < count; change++) {
      const index = Math.floor(Math.random() * characters.length)
      const previous = alphabet.indexOf(characters[index]!)
      characters[index] =
        alphabet[
          (previous + 1 + Math.floor(Math.random() * (alphabet.length - 1))) % alphabet.length
        ]!
    }
    column.text = characters.join('\n')
  }
}
function syncTimer() {
  clearInterval(timer)
  timer = undefined
  if (
    mounted &&
    !document.hidden &&
    !reducedMotion?.matches &&
    visibleColumns.value.length &&
    props.characterSpeed > 0
  ) {
    // 100% preserves the original 140 ms interval; 50% changes characters half as often.
    timer = setInterval(changeCharacters, 14000 / props.characterSpeed)
  }
}
watch([() => visibleColumns.value.length, () => props.characterSpeed], syncTimer)
onMounted(() => {
  mounted = true
  reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  reducedMotion?.addEventListener?.('change', syncTimer)
  document.addEventListener('visibilitychange', syncTimer)
  syncTimer()
})
onBeforeUnmount(() => {
  clearInterval(timer)
  reducedMotion?.removeEventListener?.('change', syncTimer)
  document.removeEventListener('visibilitychange', syncTimer)
})
</script>

<template>
  <div
    class="matrix-rain notranslate"
    translate="no"
    lang="zxx"
    :style="{ '--rain-speed': speed / 100, opacity: brightness / 100 }"
    aria-hidden="true"
    inert
  >
    <span
      v-for="(column, index) in visibleColumns"
      :key="index"
      class="matrix-rain-column"
      :style="{ ...column.style, left: `${((index + 0.5) / visibleColumns.length) * 100}%` }"
      >{{ column.text }}</span
    >
  </div>
</template>

<style src="../style/matrix-rain.css"></style>
