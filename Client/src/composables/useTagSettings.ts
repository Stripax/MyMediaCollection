import { computed, ref } from 'vue'
import { musicArtistTerms, type MusicMetadata } from '../models/music'

type GenreLimit = number | 'all'
type ArtistLimit = number | 'release' | 'all'
const genreLimit = ref<GenreLimit>(3)
const artistLimit = ref<ArtistLimit>('release')
const keys = { genres: 'mmc-genre-tag-limit', artists: 'mmc-artist-tag-limit' }
function count(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}
function persist(key: string, value: string | number) {
  try {
    localStorage.setItem(key, String(value))
  } catch {
    /* Keep the session choice. */
  }
}
export function loadTagSettings() {
  try {
    const genres = localStorage.getItem(keys.genres)
    const artists = localStorage.getItem(keys.artists)
    genreLimit.value =
      genres === 'all'
        ? 'all'
        : genres !== null && genres.trim() !== '' && count(Number(genres))
          ? Number(genres)
          : 3
    artistLimit.value =
      artists === 'all' || artists === 'release'
        ? artists
        : artists !== null && artists.trim() !== '' && count(Number(artists))
          ? Number(artists)
          : 'release'
  } catch {
    /* Keep session settings when storage is blocked. */
  }
}
export function useTagSettings() {
  return {
    genreLimit: computed({
      get: () => genreLimit.value,
      set: (value: GenreLimit) => {
        if (value !== 'all' && !count(value)) return
        genreLimit.value = value
        persist(keys.genres, value)
      },
    }),
    artistLimit: computed({
      get: () => artistLimit.value,
      set: (value: ArtistLimit) => {
        if (value !== 'all' && value !== 'release' && !count(value)) return
        artistLimit.value = value
        persist(keys.artists, value)
      },
    }),
  }
}
export function visibleGenres<T>(genres: T[]): T[] {
  return genreLimit.value === 'all' ? genres : genres.slice(0, genreLimit.value)
}
export function hiddenGenres<T>(genres: T[]): T[] {
  return genreLimit.value === 'all' ? [] : genres.slice(genreLimit.value)
}
export function hiddenArtistTags(music?: MusicMetadata | null) {
  return typeof artistLimit.value === 'number'
    ? musicArtistTerms(music).slice(artistLimit.value)
    : []
}
export function visibleArtistTags(music?: MusicMetadata | null) {
  const terms = musicArtistTerms(music)
  if (artistLimit.value === 'all') return terms
  const release = terms.filter((artist) => !artist.trackOnly)
  return artistLimit.value === 'release' ? release : terms.slice(0, artistLimit.value)
}
