import type { ClassifiedMetadata } from './classifications'

export interface MusicTrack {
  position: string
  title: string
  duration: string
  artist?: string
  type?: string
}
export interface MusicMetadata extends ClassifiedMetadata {
  discogsId: number | null
  artist: string
  title: string
  originalYear?: number | null
  yearPublished?: number | null
  label: string
  catalogNumber: string
  country: string
  imageUrl?: string | null
  mediaFormat: number
  formatDescription: string
  genres: string[]
  tracklist: MusicTrack[]
  sourceUrl?: string | null
  // Shared catalog components accept these optional fields.
  overview?: string
  releaseDate?: string | null
  ratings?: import('./ratings').SourceRating | null
}
export function emptyMusic(): MusicMetadata {
  return {
    discogsId: null,
    artist: '',
    title: '',
    label: '',
    catalogNumber: '',
    country: '',
    mediaFormat: 7,
    formatDescription: '',
    genres: [],
    tracklist: [],
  }
}
export function musicImageUrl(value?: string | null): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' &&
      ['i.discogs.com', 'img.discogs.com', 's.pixogs.com'].includes(url.hostname) &&
      !url.username &&
      !url.password &&
      !url.port
      ? url.href
      : null
  } catch {
    return null
  }
}

export function musicArtistKey(artist?: string | null): string {
  return (artist ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
}
