<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { CollectionItem } from '../models/collection'
import StarRating from './StarRating.vue'
import ToolbarTooltip from './ToolbarTooltip.vue'
import ToolbarIcon from './ToolbarIcon.vue'
import { serviceLogos } from '../models/serviceLogos'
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
const sourceName = computed(() =>
  source.value === 'BGG' ? 'BoardGameGeek' : (source.value ?? t('ratings.provider')),
)
const sourceLogo = computed(() => {
  switch (source.value?.toLowerCase()) {
    case 'tmdb':
      return serviceLogos.tmdb
    case 'igdb':
      return serviceLogos.igdb
    case 'bgg':
    case 'boardgamegeek':
      return serviceLogos.bgg
    case 'discogs':
      return serviceLogos.discogs
    case 'google books':
      return serviceLogos.googlebooks
    default:
      return undefined
  }
})
const sourceLabel = computed(() => t('ratings.sourceTooltip', { source: sourceName.value }))
const logoFailed = ref(false)
watch(sourceLogo, () => {
  logoFailed.value = false
})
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
      <ToolbarTooltip v-slot="{ describedby }" :text="sourceLabel" class="rating-row-label" portal>
        <span
          class="rating-label-icon"
          role="img"
          tabindex="0"
          :aria-label="sourceLabel"
          :aria-describedby="describedby"
        >
          <img
            v-if="sourceLogo && !logoFailed"
            :src="sourceLogo"
            alt=""
            aria-hidden="true"
            class="rating-service-logo"
            :data-source="source?.toLowerCase()"
            @error="logoFailed = true"
          />
          <ToolbarIcon v-else name="globe" />
        </span>
      </ToolbarTooltip>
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
      <ToolbarTooltip
        v-slot="{ describedby }"
        :text="t('ratings.own')"
        class="rating-row-label"
        portal
      >
        <span
          class="rating-label-icon rating-personal-icon"
          role="img"
          tabindex="0"
          :aria-label="t('ratings.own')"
          :aria-describedby="describedby"
        >
          <ToolbarIcon name="user" />
        </span>
      </ToolbarTooltip>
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
