<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { CollectionItem } from '../models/collection'
import { itemClassificationTerms } from '../models/classifications'
import FilterTag from './FilterTag.vue'
import { visibleGenres } from '../composables/useTagSettings'
import '../style/classifications.css'
const props = defineProps<{ item: CollectionItem; selected?: string }>()
const emit = defineEmits<{ select: [key: string] }>()
const { t, locale } = useI18n({ useScope: 'global' })
const genres = computed(() =>
  visibleGenres(itemClassificationTerms(props.item, 'genres', locale.value)),
)
</script>
<template>
  <div v-if="genres.length" class="genre-badges">
    <FilterTag
      v-for="genre in genres"
      :key="genre.key"
      :name="genre.name"
      :selected="selected === genre.key"
      :tooltip="
        t(selected === genre.key ? 'classifications.clearGenre' : 'classifications.showGenre')
      "
      tooltip-class="genre-tooltip"
      class="genre-badge"
      :aria-label="`${t('classifications.genre')}: ${genre.name}`"
      @select="emit('select', genre.key)"
    >
      {{ genre.name }}
    </FilterTag>
  </div>
</template>
