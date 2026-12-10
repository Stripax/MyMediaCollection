<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { MusicMetadata } from '../models/music'
import SourceRatings from './SourceRatings.vue'
defineProps<{ music: MusicMetadata }>()
const { t } = useI18n({ useScope: 'global' })
</script>
<template>
  <section class="source-details music-details">
    <h3>{{ t('music.releaseDetails') }}</h3>
    <dl>
      <div
        v-for="field in [
          'artist',
          'originalYear',
          'yearPublished',
          'formatDescription',
          'label',
          'catalogNumber',
          'country',
        ] as const"
        :key="field"
        class="source-details-row"
      >
        <dt>{{ t(`music.${field}`) }}</dt>
        <dd>{{ music[field] || t('sourceMetadata.unknown') }}</dd>
      </div>
      <div v-if="music.genres?.length" class="source-details-row">
        <dt>{{ t('music.genres') }}</dt>
        <dd>{{ music.genres.join(', ') }}</dd>
      </div>
    </dl>
    <SourceRatings v-if="music.discogsId" :ratings="music.ratings" source="Discogs" />
    <h4>{{ t('music.tracklist') }}</h4>
    <ol v-if="music.tracklist?.length" class="music-tracklist">
      <li
        v-for="(track, index) in music.tracklist"
        :key="index"
        :class="{ 'music-track-heading': track.type === 'heading' || track.type === 'index' }"
      >
        <span>{{ track.position }}</span
        ><span
          >{{ track.title }}<small v-if="track.artist"> — {{ track.artist }}</small></span
        ><span>{{ track.duration }}</span>
      </li>
    </ol>
    <p v-else>{{ t('music.noTracks') }}</p>
  </section>
</template>
<style src="../style/music.css"></style>
