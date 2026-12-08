<script setup lang="ts">
import { computed, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import type { CollectionSourceMetadata } from '../models/collection'
import SourceRatings from './SourceRatings.vue'
import SourceClassifications from './SourceClassifications.vue'

const props = defineProps<{ metadata: CollectionSourceMetadata; mediaType: number }>()
const { t, locale } = useI18n({ useScope: 'global' })
const headingId = useId()
const releaseYear = computed(
  () => props.metadata.yearPublished ?? props.metadata.releaseDate?.match(/^\d{4}/)?.[0],
)
const overview = computed(() => {
  const metadata = props.metadata
  if (metadata.source !== 'TMDB' || !metadata.localizedOverviews) return metadata.overview
  const language = locale.value === 'fi' ? 'fi' : 'en'
  return (
    metadata.localizedOverviews[language]?.trim() || metadata.localizedOverviews.en?.trim() || ''
  )
})

function formatDate(value: string, withTime = false) {
  const date = new Date(value.length === 10 ? `${value}T00:00:00Z` : value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(locale.value === 'fi' ? 'fi-FI' : 'en-GB', {
    dateStyle: 'long',
    ...(withTime ? { timeStyle: 'short' as const } : { timeZone: 'UTC' }),
  }).format(date)
}
</script>

<template>
  <section class="source-details" :aria-labelledby="headingId">
    <h3 :id="headingId">{{ t('sourceMetadata.title', { source: metadata.source }) }}</h3>
    <dl>
      <div class="source-details-row">
        <dt>{{ t('sourceMetadata.name') }}</dt>
        <dd>{{ metadata.title || t('sourceMetadata.unknown') }}</dd>
      </div>
      <div
        v-if="metadata.originalTitle && metadata.originalTitle !== metadata.title"
        class="source-details-row"
      >
        <dt>{{ t('sourceMetadata.originalTitle') }}</dt>
        <dd>{{ metadata.originalTitle }}</dd>
      </div>
      <div class="source-details-row">
        <dt>{{ t('sourceMetadata.releaseYear') }}</dt>
        <dd>{{ releaseYear || t('sourceMetadata.unknown') }}</dd>
      </div>
      <div v-if="metadata.releaseDate" class="source-details-row">
        <dt>
          {{ t(mediaType === 2 ? 'sourceMetadata.firstAirDate' : 'sourceMetadata.releaseDate') }}
        </dt>
        <dd>
          <time :datetime="metadata.releaseDate">{{ formatDate(metadata.releaseDate) }}</time>
        </dd>
      </div>
      <div v-if="metadata.platforms.length" class="source-details-row">
        <dt>{{ t('sourceMetadata.platforms') }}</dt>
        <dd>{{ metadata.platforms.join(', ') }}</dd>
      </div>
      <div class="source-details-row">
        <dt>{{ t('sourceMetadata.overview') }}</dt>
        <dd class="source-details-overview">
          {{ overview || t('sourceMetadata.noOverview') }}
        </dd>
      </div>
      <div v-if="metadata.groups?.length" class="source-details-row">
        <dt>
          {{
            t(metadata.source === 'TMDB' ? 'catalogGroups.movieSeries' : 'catalogGroups.franchise')
          }}
        </dt>
        <dd>{{ metadata.groups.map((group) => group.name).join(', ') }}</dd>
      </div>
      <template v-if="metadata.source === 'BGG'">
        <div class="source-details-row">
          <dt>{{ t('bgg.players') }}</dt>
          <dd>
            {{ metadata.minPlayers ?? t('sourceMetadata.unknown') }}–{{
              metadata.maxPlayers ?? t('sourceMetadata.unknown')
            }}
          </dd>
        </div>
        <div class="source-details-row">
          <dt>{{ t('bgg.playingTime') }}</dt>
          <dd>
            {{
              metadata.playingTime
                ? t('bgg.minutes', { count: metadata.playingTime })
                : t('sourceMetadata.unknown')
            }}
          </dd>
        </div>
        <div class="source-details-row">
          <dt>{{ t('bgg.minAge') }}</dt>
          <dd>{{ metadata.minAge ? `${metadata.minAge}+` : t('sourceMetadata.unknown') }}</dd>
        </div>
      </template>
      <template v-if="mediaType === 2">
        <div class="source-details-row">
          <dt>{{ t('tvOwnership.seasonCount') }}</dt>
          <dd>{{ metadata.numberOfSeasons ?? t('sourceMetadata.unknown') }}</dd>
        </div>
        <div class="source-details-row">
          <dt>{{ t('tvOwnership.episodeCount') }}</dt>
          <dd>{{ metadata.numberOfEpisodes ?? t('sourceMetadata.unknown') }}</dd>
        </div>
      </template>
    </dl>
    <SourceClassifications :metadata="metadata" />
    <SourceRatings :ratings="metadata.ratings" :source="metadata.source" />
    <dl v-if="metadata.fetchedAt" class="source-details-fetched">
      <div class="source-details-row">
        <dt>{{ t('sourceMetadata.fetchedAt') }}</dt>
        <dd>
          <time :datetime="metadata.fetchedAt">{{ formatDate(metadata.fetchedAt, true) }}</time>
        </dd>
      </div>
    </dl>
  </section>
</template>

<style src="../style/source-details.css"></style>
