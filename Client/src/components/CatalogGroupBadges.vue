<script setup lang="ts">
import '../style/catalog-groups.css'
import FilterTag from './FilterTag.vue'
import { catalogGroupKey, type CatalogGroup } from '../models/catalogGroups'
defineProps<{ groups: CatalogGroup[]; selected?: string }>()
const emit = defineEmits<{
  filter: [key: string]
}>()
</script>

<template>
  <div v-if="groups.length" class="catalog-group-badges">
    <FilterTag
      v-for="group in groups"
      :key="catalogGroupKey(group)"
      class="catalog-group-badge"
      :data-source="group.source"
      :name="group.name"
      :selected="selected === catalogGroupKey(group)"
      @select="emit('filter', catalogGroupKey(group))"
    />
  </div>
</template>
