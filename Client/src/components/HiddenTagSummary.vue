<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { CollectionItem } from '../models/collection'
import { itemClassificationTerms } from '../models/classifications'
import { hiddenArtistTags, hiddenGenres } from '../composables/useTagSettings'
import ToolbarTooltip from './ToolbarTooltip.vue'

const props = defineProps<{ item: CollectionItem }>()
const { t, locale } = useI18n({ useScope: 'global' })
const genres = computed(() =>
  hiddenGenres(itemClassificationTerms(props.item, 'genres', locale.value)),
)
const artists = computed(() =>
  props.item.mediaType === 5 ? hiddenArtistTags(props.item.music) : [],
)
const count = computed(() => genres.value.length + artists.value.length)
const tooltip = computed(() =>
  [
    genres.value.length
      ? `${t('tagSummary.genres')}: ${genres.value.map((genre) => genre.name).join(', ')}`
      : '',
    artists.value.length
      ? `${t('tagSummary.artists')}: ${artists.value.map((artist) => artist.label).join(', ')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n'),
)
</script>

<template>
  <ToolbarTooltip v-if="count" :text="tooltip" portal class="hidden-tag-tooltip">
    <template #default="{ describedby }">
      <span
        class="hidden-tag-summary"
        tabindex="0"
        :aria-label="t('tagSummary.label', { count }) + ': ' + tooltip"
        :aria-describedby="describedby"
        >+{{ count }}</span
      >
    </template>
    <template #content>
      <template v-if="genres.length">
        <strong>{{ t('tagSummary.genres') }}:</strong>
        {{ genres.map((genre) => genre.name).join(', ') }}
      </template>
      <template v-if="genres.length && artists.length"><br /><br /></template>
      <template v-if="artists.length">
        <strong>{{ t('tagSummary.artists') }}:</strong>
        {{ artists.map((artist) => artist.label).join(', ') }}
      </template>
    </template>
  </ToolbarTooltip>
</template>
