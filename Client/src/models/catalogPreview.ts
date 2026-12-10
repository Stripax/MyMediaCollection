import type { CollectionItem } from './collection'
import type { TmdbResult } from './tmdb'
import type { IgdbResult } from './igdb'

// Display-only adapter for the existing cover/source-details components.
export function catalogPreviewItem(result: TmdbResult | IgdbResult): CollectionItem {
  const movie = 'tmdbId' in result
  return {
    id: 0,
    name: result.title,
    mediaType: movie ? 1 : 3,
    mediaFormat: null,
    info: null,
    ...(movie
      ? { tmdbId: result.tmdbId, posterPath: result.posterPath }
      : { igdbId: result.igdbId, coverImageId: result.coverImageId }),
    sourceMetadata: {
      classifications: result.classifications,
      localizedClassifications: result.localizedClassifications,
      ratings: result.ratings,
      source: movie ? 'TMDB' : 'IGDB',
      title: result.title,
      originalTitle: movie ? result.originalTitle : null,
      overview: result.overview,
      localizedOverviews: movie ? result.localizedOverviews : undefined,
      releaseDate: result.releaseDate,
      language: movie ? result.language : null,
      platforms: movie ? [] : result.platforms,
      sourceUrl: movie ? null : result.sourceUrl,
      fetchedAt: null,
      groups: result.groups,
    },
  }
}
