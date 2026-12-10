<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { CollectionPageSize } from '../models/collection'
import SelectControl from './SelectControl.vue'
import ToolbarTooltip from './ToolbarTooltip.vue'
import '../style/collection-pagination.css'

const props = defineProps<{
  page: number
  pageCount: number
  total: number
  disabled: boolean
}>()
const pageSize = defineModel<CollectionPageSize>('pageSize', { required: true })
const emit = defineEmits<{ change: [page: number] }>()
const { t } = useI18n({ useScope: 'global' })
const start = computed(() => (pageSize.value === 'all' ? 1 : (props.page - 1) * pageSize.value + 1))
const end = computed(() =>
  pageSize.value === 'all' ? props.total : Math.min(props.page * pageSize.value, props.total),
)
const pages = computed(() => {
  const numbers =
    props.pageCount <= 3
      ? Array.from({ length: props.pageCount }, (_, index) => index + 1)
      : [...new Set([props.page, Math.min(props.page + 1, props.pageCount), props.pageCount])]
  const result: (number | string)[] = []
  let previous = 0
  for (const page of numbers) {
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
    <div class="collection-pagination-settings">
      <label class="collection-page-size">
        <span>{{ t('collection.pagination.pageSize') }}</span>
        <SelectControl>
          <select v-model="pageSize" name="PageSize" :disabled="disabled">
            <option :value="10">10</option>
            <option :value="20">20</option>
            <option :value="30">30</option>
            <option :value="50">50</option>
            <option value="all">{{ t('collection.filters.all') }}</option>
          </select>
        </SelectControl>
      </label>
      <div v-if="pageCount > 1" class="collection-pagination-controls">
        <ToolbarTooltip
          v-slot="{ describedby }"
          :text="t('collection.pagination.first')"
          class="collection-page-first-tooltip"
          portal
        >
          <button
            type="button"
            class="collection-page-boundary collection-page-first"
            :aria-label="t('collection.pagination.first')"
            :aria-describedby="describedby"
            :disabled="disabled || page === 1"
            @click="emit('change', 1)"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M5 5v14M18 5l-7 7 7 7" />
            </svg>
          </button>
        </ToolbarTooltip>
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
          <span v-else class="collection-page-gap" aria-hidden="true">...</span>
        </template>
        <button
          type="button"
          class="collection-page-next"
          :disabled="disabled || page === pageCount"
          @click="emit('change', page + 1)"
        >
          {{ t('collection.pagination.next') }}
        </button>
        <ToolbarTooltip
          v-slot="{ describedby }"
          :text="t('collection.pagination.last')"
          class="collection-page-last-tooltip"
          portal
        >
          <button
            type="button"
            class="collection-page-boundary collection-page-last"
            :aria-label="t('collection.pagination.last')"
            :aria-describedby="describedby"
            :disabled="disabled || page === pageCount"
            @click="emit('change', pageCount)"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M19 5v14M6 5l7 7-7 7" />
            </svg>
          </button>
        </ToolbarTooltip>
      </div>
    </div>
  </nav>
</template>
