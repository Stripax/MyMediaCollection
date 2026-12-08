<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import '../style/ratings.css'
const value = defineModel<number | null>({ default: null })
const props = defineProps<{ editable?: boolean }>()
const { t, locale } = useI18n({ useScope: 'global' })
const hover = ref<number | null>(null)
const shown = computed(() => hover.value ?? value.value ?? 0)
const choices = Array.from({ length: 9 }, (_, index) => 1 + index / 2)
const group = ref<HTMLElement | null>(null)
function choose(rating: number | null) {
  value.value = rating
  hover.value = null
}
const format = (rating: number) =>
  new Intl.NumberFormat(locale.value, { maximumFractionDigits: 1 }).format(rating)
function keydown(event: KeyboardEvent) {
  if (!props.editable) return
  let next = value.value ?? 1
  if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = Math.min(5, next + 0.5)
  else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = Math.max(1, next - 0.5)
  else if (event.key === 'Home') next = 1
  else if (event.key === 'End') next = 5
  else return
  event.preventDefault()
  value.value = next
  void nextTick(() =>
    group.value?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus(),
  )
}
</script>
<template>
  <div class="star-rating" :class="{ 'star-rating-editable': editable }">
    <span v-if="editable" class="rating-field-label">{{ t('ratings.own') }}</span>
    <div
      ref="group"
      class="rating-stars"
      :role="editable ? 'radiogroup' : 'img'"
      :aria-label="editable ? t('ratings.own') : t('ratings.stars', { rating: format(value ?? 0) })"
      @mouseleave="hover = null"
      @keydown="keydown"
    >
      <span class="rating-star-icons" aria-hidden="true"
        ><span v-for="star in 5" :key="star" class="rating-star-icon"
          ><svg viewBox="0 0 24 24" class="rating-star-base">
            <path
              d="m12 2.5 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5L2.6 9.3l6.5-.9Z"
            /></svg
          ><svg
            viewBox="0 0 24 24"
            class="rating-star-fill"
            :style="{
              clipPath: `inset(0 ${100 - Math.max(0, Math.min(1, shown - star + 1)) * 100}% 0 0)`,
            }"
          >
            <path
              d="m12 2.5 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5L2.6 9.3l6.5-.9Z"
            /></svg></span
      ></span>
      <span v-if="editable" class="rating-star-choices"
        ><button
          v-for="rating in choices"
          :key="rating"
          type="button"
          role="radio"
          :aria-checked="value === rating"
          :aria-label="t('ratings.choose', { rating: format(rating) })"
          :tabindex="value === rating || (value === null && rating === 1) ? 0 : -1"
          :data-rating="rating"
          @mouseenter="hover = rating"
          @click="choose(rating)"
      /></span>
    </div>
    <span v-if="editable" class="rating-current">{{
      value === null ? t('ratings.noOwn') : t('ratings.stars', { rating: format(value) })
    }}</span>
    <button
      v-if="editable && value !== null"
      type="button"
      class="rating-clear"
      @click="choose(null)"
    >
      {{ t('ratings.clear') }}
    </button>
  </div>
</template>
