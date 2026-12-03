<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { CollectionPageSize } from '../models/collection'
import '../style/collection-pagination.css'

const props = defineProps<{
  page: number
  pageCount: number
  pageSize: CollectionPageSize
  total: number
  disabled: boolean
}>()
const emit = defineEmits<{ change: [page: number] }>()
const { t } = useI18n({ useScope: 'global' })
const start = computed(() => (props.pageSize === 'all' ? 1 : (props.page - 1) * props.pageSize + 1))
const end = computed(() =>
  props.pageSize === 'all' ? props.total : Math.min(props.page * props.pageSize, props.total),
)
const pages = computed(() => {
  const numbers = new Set([1, props.pageCount])
  for (
    let page = Math.max(1, props.page - 1);
    page <= Math.min(props.pageCount, props.page + 1);
    page++
  )
    numbers.add(page)
  if (props.pageCount <= 7) for (let page = 1; page <= props.pageCount; page++) numbers.add(page)
  const result: (number | string)[] = []
  let previous = 0
  for (const page of [...numbers].sort((a, b) => a - b)) {
    if (page - previous > 1) result.push(`gap-${page}`)
    result.push(page)
    previous = page
  }
  return result
})
</script>

<template>
  <nav class="collection-pagination" :aria-label="t('collection.pagination.label')">
    <p class="collection-pagination-range" role="status">
      {{ t('collection.pagination.range', { start, end, total }) }}
    </p>
    <div v-if="pageCount > 1" class="collection-pagination-controls">
      <button
        type="button"
        class="collection-page-previous"
        :disabled="disabled || page === 1"
        @click="emit('change', page - 1)"
      >
        {{ t('collection.pagination.previous') }}
      </button>
      <template v-for="entry in pages" :key="entry">
        <button
          v-if="typeof entry === 'number'"
          type="button"
          class="collection-page-number"
          :data-page="entry"
          :aria-current="entry === page ? 'page' : undefined"
          :aria-label="t('collection.pagination.page', { page: entry })"
          :disabled="disabled"
          @click="emit('change', entry)"
        >
          {{ entry }}
        </button>
        <span v-else class="collection-page-gap" aria-hidden="true">…</span>
      </template>
      <button
        type="button"
        class="collection-page-next"
        :disabled="disabled || page === pageCount"
        @click="emit('change', page + 1)"
      >
        {{ t('collection.pagination.next') }}
      </button>
    </div>
  </nav>
</template>
