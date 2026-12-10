<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { itemVersions, type CollectionItem } from '../models/collection'
import type { CollectionFilters } from '../composables/useCollectionFilters'
import FilterTag from './FilterTag.vue'
import '../style/game-copy-type-badges.css'

const props = defineProps<{ item: CollectionItem; selected: CollectionFilters['copyType'] }>()
const emit = defineEmits<{ select: [type: Exclude<CollectionFilters['copyType'], ''>] }>()
const { t } = useI18n({ useScope: 'global' })
const types = computed(() => [
  ...new Set(
    itemVersions(props.item).map((version) =>
      version.isPhysical === true
        ? 'physical'
        : version.isPhysical === false
          ? 'digital'
          : 'unknown',
    ),
  ),
])
function label(type: (typeof types.value)[number]) {
  return t(
    type === 'physical'
      ? 'collection.physicalCopy'
      : type === 'digital'
        ? 'collection.digitalCopy'
        : 'collection.unknownCopy',
  )
}
</script>
<template>
  <div class="game-copy-type-badges">
    <FilterTag
      v-for="type in types"
      :key="type"
      class="game-copy-type-badge"
      :data-copy-type="type"
      :name="label(type)"
      :aria-label="`${t('collection.copyType')}: ${label(type)}`"
      :selected="selected === type"
      :tooltip="t(selected === type ? 'tagFilters.copyType.clear' : `tagFilters.copyType.${type}`)"
      tooltip-class="game-copy-type-tooltip"
      @select="emit('select', type)"
    />
  </div>
</template>
