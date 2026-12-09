<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import FilterTag from './FilterTag.vue'
import type { CollectionFilters } from '../composables/useCollectionFilters'
import {
  mediaFormats,
  musicFormats,
  bookFormats,
  otherOption,
  itemVersions,
  hasIndividualSeasons,
  versionFormats,
  type CollectionItem,
} from '../models/collection'
const props = defineProps<{ item: CollectionItem; filters?: CollectionFilters }>()
const emit = defineEmits<{
  select: [
    field: 'format' | 'collectionType',
    value: number | 'unknown' | 'collection' | 'completeBox' | 'single',
  ]
}>()
const { t } = useI18n({ useScope: 'global' })
const formats = computed(() => [...new Set(itemVersions(props.item).flatMap(versionFormats))])
function label(value: number | null) {
  if (props.item.mediaType === 6)
    return t(bookFormats.find((option) => option.value === value)?.label ?? 'common.other')
  if (props.item.mediaType === 5 && value !== null && value !== otherOption)
    return t(`music.formats.${value}`)
  return value === otherOption
    ? t('common.other')
    : ((props.item.mediaType === 5 ? musicFormats : mediaFormats).find(
        (format) => format.value === value,
      )?.label ?? '—')
}
</script>
<template>
  <div class="media-format-badges">
    <FilterTag
      v-if="item.isCollection"
      class="media-format-badge"
      :name="t('mediaCollection.label')"
      :selected="filters?.collectionType === 'collection'"
      @select="emit('select', 'collectionType', 'collection')"
    />
    <FilterTag
      v-if="
        item.mediaType === 2 &&
        !item.isCollection &&
        itemVersions(item).some((version) => version.isCompleteBox)
      "
      class="media-format-badge media-complete-box-badge"
      :name="t('tvOwnership.completeBoxShort')"
      :selected="filters?.collectionType === 'completeBox'"
      @select="emit('select', 'collectionType', 'completeBox')"
    />
    <FilterTag
      v-if="
        item.mediaType === 2 && !item.isCollection && itemVersions(item).some(hasIndividualSeasons)
      "
      class="media-format-badge media-individual-seasons-badge"
      :name="t('tvOwnership.individualSeasons')"
      :selected="filters?.collectionType === 'single'"
      @select="emit('select', 'collectionType', 'single')"
    />
    <FilterTag
      v-for="format in formats"
      :key="format ?? 'unknown'"
      class="media-format-badge"
      :data-media-format="format ?? 'unknown'"
      :aria-label="`${t('itemForm.mediaFormat')}: ${label(format)}`"
      :name="label(format)"
      :selected="filters?.format === (format ?? 'unknown')"
      @select="emit('select', 'format', format ?? 'unknown')"
    />
  </div>
</template>
<style src="../style/media-format-badges.css"></style>
