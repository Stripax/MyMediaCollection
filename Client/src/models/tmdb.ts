import type { TmdbSeason } from './collection'
import type { ClassifiedMetadata } from './classifications'

export interface TmdbResult extends ClassifiedMetadata {
  ratings?: import('./ratings').SourceRating | null
  groups?: import('./catalogGroups').CatalogGroup[] | null
  tmdbId: number
  mediaType: number
  language: string
  title: string
  originalTitle: string
  overview: string
  localizedOverviews?: Partial<Record<'fi' | 'en', string>> | null
  releaseDate: string | null
  posterPath: string | null
  numberOfSeasons?: number | null
  numberOfEpisodes?: number | null
  seasons?: TmdbSeason[]
}

export interface TmdbSearchPage {
  page: number
  totalPages: number
  results: TmdbResult[]
}

export function posterUrl(path: string | null | undefined) {
  return path && /^\/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(path)
    ? `https://image.tmdb.org/t/p/w185${path}`
    : null
}
