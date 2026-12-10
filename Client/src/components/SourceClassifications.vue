<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  classificationTerms,
  type ClassifiedMetadata,
  type ClassificationKind,
} from '../models/classifications'
import '../style/classifications.css'
const props = defineProps<{ metadata: ClassifiedMetadata }>()
const { t, locale } = useI18n({ useScope: 'global' })
const groups = computed(() =>
  (['genres', 'topics', 'mechanics'] as ClassificationKind[])
    .map((kind) => ({ kind, terms: classificationTerms(props.metadata, kind, locale.value) }))
    .filter((group) => group.terms.length),
)
</script>
<template>
  <dl v-if="groups.length" class="source-classifications">
    <div v-for="group in groups" :key="group.kind" :data-classification="group.kind">
      <dt>{{ t(`classifications.${group.kind}`) }}</dt>
      <dd>{{ group.terms.map((term) => term.name).join(', ') }}</dd>
    </div>
  </dl>
</template>
