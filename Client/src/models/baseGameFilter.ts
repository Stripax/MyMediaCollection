import type { BoardGameReference } from './collection'

export function baseGameFilterKey(game: BoardGameReference) {
  return game.bggId
    ? `bgg:${game.bggId}`
    : game.collectionItemId
      ? `item:${game.collectionItemId}`
      : `name:${game.name.trim().normalize('NFC').toLocaleLowerCase('en')}`
}
