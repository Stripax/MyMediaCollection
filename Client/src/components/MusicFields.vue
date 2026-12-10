<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { MusicMetadata } from '../models/music'
const music = defineModel<MusicMetadata>({ required: true })
const { t } = useI18n({ useScope: 'global' })
</script>
<template>
  <div class="item-form-fields music-fields">
    <label
      v-for="field in ['artist', 'label', 'catalogNumber', 'country'] as const"
      :key="field"
      class="item-form-field"
    >
      <span>{{ t(`music.${field}`) }}</span
      ><input
        v-model="music[field]"
        :name="field"
        type="text"
        :maxlength="field === 'country' ? 100 : 500"
      />
    </label>
    <label
      v-for="field in ['originalYear', 'yearPublished'] as const"
      :key="field"
      class="item-form-field"
    >
      <span>{{ t(`music.${field}`) }}</span
      ><input
        :value="music[field] ?? ''"
        :name="field"
        type="number"
        min="1"
        max="9999"
        @input="
          music[field] = ($event.target as HTMLInputElement).value
            ? Number(($event.target as HTMLInputElement).value)
            : null
        "
      />
    </label>
    <label class="item-form-field"
      ><span>{{ t('music.genres') }}</span
      ><input
        :value="music.genres.join(', ')"
        name="MusicGenres"
        maxlength="2000"
        @input="
          music.genres = ($event.target as HTMLInputElement).value
            .split(',')
            .map((value) => value.trim())
            .filter(Boolean)
        "
    /></label>
    <h4>{{ t('music.tracklist') }}</h4>
    <div v-for="(track, index) in music.tracklist" :key="index" class="music-track-fields">
      <label class="item-form-field"
        ><span>{{ t('music.position') }}</span
        ><input v-model="track.position" :name="`TrackPosition${index}`" maxlength="30"
      /></label>
      <label class="item-form-field"
        ><span>{{ t('music.trackTitle') }}</span
        ><input v-model="track.title" :name="`TrackTitle${index}`" maxlength="500" required
      /></label>
      <label class="item-form-field"
        ><span>{{ t('music.duration') }}</span
        ><input v-model="track.duration" :name="`TrackDuration${index}`" maxlength="30"
      /></label>
      <button type="button" @click="music.tracklist.splice(index, 1)">
        {{ t('music.removeTrack') }}
      </button>
    </div>
    <button
      type="button"
      :disabled="music.tracklist.length >= 1000"
      @click="
        music.tracklist.push({
          position: String(music.tracklist.length + 1),
          title: '',
          duration: '',
        })
      "
    >
      {{ t('music.addTrack') }}
    </button>
  </div>
</template>
<style src="../style/music.css"></style>
