<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { CollectionItem } from '../models/collection'
import StarRating from './StarRating.vue'
import ToolbarTooltip from './ToolbarTooltip.vue'
const props = defineProps<{ item: CollectionItem }>()
const { t, locale } = useI18n({ useScope: 'global' })
const rating = computed(() =>
  props.item.mediaType === 6
    ? props.item.book?.ratings
    : props.item.mediaType === 5
      ? props.item.music?.ratings
      : props.item.sourceMetadata?.ratings,
)
const source = computed(
  () =>
    rating.value?.source ??
    (props.item.mediaType === 6
      ? 'Google Books'
      : props.item.mediaType === 5
        ? 'Discogs'
        : props.item.sourceMetadata?.source),
)
const ownTooltip = computed(() =>
  t('ratings.stars', {
    rating: new Intl.NumberFormat(locale.value, { maximumFractionDigits: 1 }).format(
      props.item.userRating ?? 0,
    ),
  }),
)
const tooltip = computed(() => {
  const name = source.value === 'BGG' ? 'BoardGameGeek' : (source.value ?? t('ratings.provider'))
  if (rating.value?.average == null) return `${name} · ${t('ratings.unavailable')}`
  const score = new Intl.NumberFormat(locale.value, { maximumFractionDigits: 1 }).format(
    rating.value.average,
  )
  const votes =
    rating.value.count == null
      ? t('ratings.unknownCount')
      : t('ratings.votes', {
          count: new Intl.NumberFormat(locale.value).format(rating.value.count),
        })
  return `${name}${source.value === 'IGDB' ? ` · ${t('ratings.users')}` : ''}: ${score} / ${rating.value.scale} · ${votes}`
})
</script>
<template>
  <div class="collection-ratings">
    <div class="source-ratings rating-source-score">
      <span class="rating-row-label">{{ source ?? t('ratings.providerShort') }}</span>
      <ToolbarTooltip
        v-if="rating?.average != null"
        v-slot="{ describedby }"
        :text="tooltip"
        class="rating-tooltip"
      >
        <span
          class="rating-source-stars"
          role="img"
          tabindex="0"
          :aria-label="tooltip"
          :aria-describedby="describedby"
        >
          <StarRating :model-value="(rating.average / rating.scale) * 5" aria-hidden="true" />
        </span>
      </ToolbarTooltip>
      <small v-else>{{ t('ratings.unavailable') }}</small>
    </div>
    <div class="rating-own-score">
      <span class="rating-row-label">{{ t('ratings.own') }}</span>
      <ToolbarTooltip
        v-if="item.userRating != null"
        v-slot="{ describedby }"
        :text="ownTooltip"
        class="rating-tooltip rating-own-tooltip"
      >
        <span
          class="rating-source-stars rating-own-stars"
          role="img"
          tabindex="0"
          :aria-label="ownTooltip"
          :aria-describedby="describedby"
        >
          <StarRating :model-value="item.userRating" aria-hidden="true" />
        </span>
      </ToolbarTooltip>
      <small v-else>{{ t('ratings.noOwn') }}</small>
    </div>
  </div>
</template>
