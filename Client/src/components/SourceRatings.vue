<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import StarRating from './StarRating.vue'
import type { SourceRating } from '../models/ratings'
import '../style/ratings.css'
defineProps<{
  ratings?: SourceRating | null
  source?: string
  userOnly?: boolean
  stars?: boolean
}>()
const { t, locale } = useI18n({ useScope: 'global' })
const score = (value: number) =>
  new Intl.NumberFormat(locale.value, { maximumFractionDigits: 1 }).format(value)
const count = (value: number) => new Intl.NumberFormat(locale.value).format(value)
const name = (source?: string) => (source === 'BGG' ? 'BoardGameGeek' : (source ?? ''))
</script>
<template>
  <div class="source-ratings">
    <div class="source-user-rating">
      <strong
        >{{ name(ratings?.source ?? source) || t('ratings.provider')
        }}<template v-if="ratings?.source === 'IGDB'"> · {{ t('ratings.users') }}</template></strong
      >
      <template v-if="ratings?.average != null">
        <StarRating v-if="stars" :model-value="(ratings.average / ratings.scale) * 5" />
        <span class="rating-average">{{ score(ratings.average) }} / {{ ratings.scale }}</span>
        <small>{{
          ratings.count != null
            ? t('ratings.votes', { count: count(ratings.count) })
            : t('ratings.unknownCount')
        }}</small>
      </template>
      <small v-else>{{ t('ratings.unavailable') }}</small>
    </div>
    <div v-if="!userOnly && ratings?.source === 'IGDB'" class="source-critic-rating">
      <strong>IGDB · {{ t('ratings.critics') }}</strong>
      <template v-if="ratings.criticAverage != null"
        ><span class="rating-average">{{ score(ratings.criticAverage) }} / {{ ratings.scale }}</span
        ><small>{{
          ratings.criticCount != null
            ? t('ratings.criticVotes', { count: count(ratings.criticCount) })
            : t('ratings.unknownCount')
        }}</small></template
      >
      <small v-else>{{ t('ratings.unavailable') }}</small>
    </div>
  </div>
</template>
