import {
  mediaFormats,
  gamePlatforms,
  boardGameFormats,
  musicFormats,
  bookFormats,
} from './collection'

export interface CollectionDefaults {
  bookFormat?: number
  musicFormat?: number
  mediaFormat: number
  gamePlatform: number | ''
  boardGameFormat: number
  isPhysical: boolean
}
const original: CollectionDefaults = {
  bookFormat: 11,
  musicFormat: 7,
  mediaFormat: 1,
  gamePlatform: '',
  boardGameFormat: 4,
  isPhysical: false,
}
const session = { ...original }
const keys = {
  bookFormat: 'mmc-default-book-format',
  musicFormat: 'mmc-default-music-format',
  mediaFormat: 'mmc-default-media-format',
  gamePlatform: 'mmc-default-game-platform',
  boardGameFormat: 'mmc-default-board-game-format',
  isPhysical: 'mmc-default-game-is-physical',
}
function readStoredValue<T>(key: string, values: readonly T[], fallback: T, sessionFallback: T): T {
  try {
    const saved = localStorage.getItem(key)
    return values.find((value) => String(value) === saved) ?? fallback
  } catch {
    return sessionFallback
  }
}
export function readCollectionDefaults(): CollectionDefaults {
  return {
    bookFormat: readStoredValue(
      keys.bookFormat,
      bookFormats.map((option) => option.value),
      11,
      session.bookFormat ?? 11,
    ),
    musicFormat: readStoredValue(
      keys.musicFormat,
      musicFormats.map((entry) => entry.value),
      7,
      session.musicFormat ?? 7,
    ),
    mediaFormat: readStoredValue(
      keys.mediaFormat,
      mediaFormats.map((entry) => entry.value),
      original.mediaFormat,
      session.mediaFormat,
    ),
    gamePlatform: readStoredValue<number | ''>(
      keys.gamePlatform,
      ['', ...gamePlatforms.map((entry) => entry.value)],
      original.gamePlatform,
      session.gamePlatform,
    ),
    boardGameFormat: readStoredValue(
      keys.boardGameFormat,
      boardGameFormats.map((entry) => entry.value),
      original.boardGameFormat,
      session.boardGameFormat,
    ),
    isPhysical: readStoredValue(
      keys.isPhysical,
      [false, true],
      original.isPhysical,
      session.isPhysical,
    ),
  }
}
export function saveCollectionDefaults(settings: CollectionDefaults) {
  Object.assign(session, settings)
  for (const field of Object.keys(keys) as (keyof CollectionDefaults)[]) {
    try {
      localStorage.setItem(keys[field], String(settings[field]))
    } catch {
      /* Retain session defaults if storage is blocked. */
    }
  }
}
export function resetCollectionDefaults(): CollectionDefaults {
  const defaults = { ...original }
  saveCollectionDefaults(defaults)
  return defaults
}
