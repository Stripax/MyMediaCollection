<script setup lang="ts">
import { ref } from 'vue'
import CatalogFranchiseField from './CatalogFranchiseField.vue'
import type { CatalogGroup, ManualGroupSelection } from '../models/catalogGroups'
const selections = defineModel<ManualGroupSelection[]>({ required: true })
defineProps<{
  mediaType: number
  sessionKey: string
  current?: CatalogGroup[] | null
  providerGroups?: CatalogGroup[] | null
}>()
const field = ref<InstanceType<typeof CatalogFranchiseField> | null>(null)
defineExpose({ commit: () => field.value?.commit() ?? true })
</script>
<template>
  <CatalogFranchiseField
    ref="field"
    v-model="selections"
    :media-type="mediaType"
    :current="current"
    :provider-groups="providerGroups"
    :session-key="sessionKey"
  />
</template>
