<script setup lang="ts">
import { apiRequest } from '../demo/transport'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import CatalogImportDialog from './CatalogImportDialog.vue'
import type { CollectionItem } from '../models/collection'
import { posterUrl, type TmdbResult } from '../models/tmdb'

const props = defineProps<{
  groupId: number
  items: CollectionItem[]
  previewedId?: number | null
}>()
const emit = defineEmits<{
  'select-owned': [id: number]
  saved: []
  preview: [movie: TmdbResult]
}>()
const { t, locale } = useI18n({ useScope: 'global' })
const movies = ref<TmdbResult[]>([])
const loading = ref(false)
const failed = ref(false)
const importer = ref<InstanceType<typeof CatalogImportDialog> | null>(null)
let request: AbortController | undefined
let previewRequest: AbortController | undefined
let previewRequestId: number | null = null
async function previewMovie(movie: TmdbResult) {
  previewRequest?.abort()
  const ownedId = owned.value.get(movie.tmdbId)
  if (ownedId !== undefined) {
    emit('select-owned', ownedId)
    return
  }
  emit('preview', movie)
  if (movie.overview.trim() || locale.value === 'en') return
  const controller = new AbortController()
  previewRequest = controller
  previewRequestId = movie.tmdbId
  try {
    const response = await apiRequest(
      `/api/tmdb/details?tmdbId=${movie.tmdbId}&mediaType=1&language=en-US`,
      { signal: controller.signal },
    )
    if (!response.ok) return
    const english: TmdbResult = await response.json()
    if (
      !controller.signal.aborted &&
      props.previewedId === movie.tmdbId &&
      english.tmdbId === movie.tmdbId
    )
      emit('preview', { ...movie, overview: english.overview })
  } catch {
    /* Missing secondary-language details must not prevent previewing. */
  }
}
const owned = computed(() => {
  const entries = new Map<number, number>()
  for (const item of props.items) {
    if (item.mediaType !== 1) continue
    if (item.tmdbId) entries.set(item.tmdbId, item.id)
    for (const content of item.collectionContents ?? [])
      if (content.tmdbId) entries.set(content.tmdbId, item.id)
  }
  return entries
})
async function load() {
  request?.abort()
  previewRequest?.abort()
  const controller = new AbortController()
  request = controller
  loading.value = true
  failed.value = false
  movies.value = []
  try {
    const language = locale.value === 'fi' ? 'fi-FI' : 'en-US'
    const response = await apiRequest(
      `/api/tmdb/collections/${props.groupId}/movies?language=${language}`,
      {
        signal: controller.signal,
      },
    )
    if (!response.ok) throw new Error('Collection unavailable')
    const results: TmdbResult[] = await response.json()
    if (!Array.isArray(results)) throw new Error('Invalid collection response')
    if (!controller.signal.aborted) {
      movies.value = results
      const current = results.find((movie) => movie.tmdbId === props.previewedId)
      if (current) void previewMovie(current)
    }
  } catch {
    if (!controller.signal.aborted) failed.value = true
  } finally {
    if (request === controller) loading.value = false
  }
}
watch([() => props.groupId, locale], load, { immediate: true })
watch(
  () => props.previewedId,
  (id) => {
    if (id !== previewRequestId) previewRequest?.abort()
  },
)
onBeforeUnmount(() => {
  request?.abort()
  previewRequest?.abort()
})
</script>

<template>
  <section class="catalog-group-movies" :aria-label="t('catalogGroups.allMovies')">
    <strong>{{ t('catalogGroups.allMovies') }}</strong>
    <p v-if="loading" role="status">{{ t('catalogGroups.loadingMovies') }}</p>
    <p v-else-if="failed" role="alert">
      {{ t('catalogGroups.moviesError') }}
      <button type="button" @click="load">{{ t('catalogGroups.retry') }}</button>
    </p>
    <p v-else-if="!movies.length">{{ t('catalogGroups.noMovies') }}</p>
    <ul v-else class="catalog-group-movie-list">
      <li v-for="movie in movies" :key="movie.tmdbId" :data-movie-id="movie.tmdbId">
        <img
          v-if="posterUrl(movie.posterPath)"
          :src="posterUrl(movie.posterPath)!"
          alt=""
          width="40"
          height="60"
          loading="lazy"
        />
        <div class="catalog-group-movie-title">
          <button
            type="button"
            class="catalog-group-preview-name"
            :aria-pressed="previewedId === movie.tmdbId"
            @click="previewMovie(movie)"
          >
            {{ movie.title || movie.originalTitle }}
          </button>
          <small v-if="movie.releaseDate">{{ movie.releaseDate.slice(0, 4) }}</small>
          <small v-if="owned.has(movie.tmdbId)">{{ t('catalogGroups.owned') }}</small>
        </div>
        <button
          v-if="!owned.has(movie.tmdbId)"
          type="button"
          class="positive-button"
          :aria-label="t('catalogGroups.addMovie', { name: movie.title || movie.originalTitle })"
          @click="importer?.openMovie(movie, $event.currentTarget as HTMLElement)"
        >
          {{ t('itemForm.add') }}
        </button>
      </li>
    </ul>
    <CatalogImportDialog
      ref="importer"
      category="movies"
      source="tmdb"
      hide-trigger
      @saved="emit('saved')"
    />
  </section>
</template>
