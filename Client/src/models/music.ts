import type { ClassifiedMetadata } from './classifications'

export interface MusicArtist {
  discogsId?: number | null
  name: string
  nameVariation?: string
  join?: string
}
export interface MusicTrack {
  artists?: MusicArtist[] | null
  position: string
  title: string
  duration: string
  artist?: string
  type?: string
}
export interface MusicMetadata extends ClassifiedMetadata {
  artists?: MusicArtist[] | null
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

export function isVariousArtist(artist: MusicArtist) {
  return (
    artist.discogsId === 194 ||
    ['various', 'various artists', 'va'].includes(musicArtistKey(artist.name))
  )
}
export function musicArtistLabel(artist: MusicArtist) {
  return isVariousArtist(artist) ? 'VA' : artist.nameVariation?.trim() || artist.name.trim()
}
export function releaseArtists(music?: MusicMetadata | null): MusicArtist[] {
  return music?.artists?.length
    ? music.artists
    : music?.artist.trim()
      ? [{ name: music.artist.trim() }]
      : []
}
export function musicDisplayArtist(music?: MusicMetadata | null) {
  const artists = releaseArtists(music)
  return artists.some(isVariousArtist)
    ? 'VA'
    : music?.artist.trim() || artists.map(musicArtistLabel).join(', ')
}
export function trackArtistNames(track: MusicTrack) {
  return track.artists?.length
    ? track.artists.map(musicArtistLabel).join(', ')
    : (track.artist ?? '')
}
export function musicArtistTerms(music?: MusicMetadata | null) {
  const terms = new Map<
    string,
    { value: string; label: string; names: string[]; trackOnly: boolean }
  >()
  function add(artist: MusicArtist, trackOnly: boolean) {
    const label = musicArtistLabel(artist)
    if (!label) return
    const value = isVariousArtist(artist)
      ? 'discogs:194'
      : artist.discogsId
        ? `discogs:${artist.discogsId}`
        : musicArtistKey(label)
    const previous = terms.get(value)
    const names = [
      ...new Set(
        [...(previous?.names ?? []), artist.name, artist.nameVariation ?? '', label].filter(
          (name) => name.trim(),
        ),
      ),
    ]
    terms.set(value, {
      value,
      label: previous?.label ?? label,
      names,
      trackOnly: previous ? previous.trackOnly && trackOnly : trackOnly,
    })
  }
  releaseArtists(music).forEach((artist) => add(artist, false))
  for (const track of music?.tracklist ?? []) {
    const artists = track.artists?.length
      ? track.artists
      : track.artist?.trim()
        ? [{ name: track.artist.trim() }]
        : []
    artists.forEach((artist) => add(artist, true))
  }
  return [...terms.values()]
}
export function musicMatchesArtist(music: MusicMetadata | null | undefined, filter: string) {
  return musicArtistTerms(music).some(
    (artist) =>
      artist.value === filter ||
      (!filter.startsWith('discogs:') &&
        artist.names.some((name) => musicArtistKey(name) === filter)),
  )
}
