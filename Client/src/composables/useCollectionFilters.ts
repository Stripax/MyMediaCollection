import { computed, reactive, watch } from 'vue'
import { catalogGroupKey, itemCatalogGroups } from '../models/catalogGroups'
import { itemClassificationTerms, type ClassificationKind } from '../models/classifications'
import { baseGameFilterKey } from '../models/baseGameFilter'
import { musicArtistKey } from '../models/music'
import {
  boardGameKind,
  boardGameParents,
  hasIndividualSeasons,
  itemVersions,
  versionFormats,
  mediaCategories,
  type CollectionCategory,
  type CollectionItem,
} from '../models/collection'

type ValueFilter = number | '' | 'unknown'
export interface CollectionFilters {
  loanStatus: '' | 'loaned'
  artist: string
  baseGame: string
  genres: string
  topics: string
  mechanics: string
  userRating: number | '' | 'unrated'
  group: string
  category: number | ''
  format: ValueFilter
  platform: ValueFilter
  store: number | '' | 'none'
  copyType: '' | 'physical' | 'digital' | 'unknown'
  gameType: ValueFilter
  boardKind: ValueFilter
  collectionType: '' | 'single' | 'collection' | 'completeBox'
}

function defaults(): CollectionFilters {
  return {
    loanStatus: '',
    artist: '',
    baseGame: '',
    genres: '',
    topics: '',
    mechanics: '',
    userRating: '',
    group: '',
    category: '',
    format: '',
    platform: '',
    store: '',
    copyType: '',
    gameType: '',
    boardKind: '',
    collectionType: '',
  }
}

export function useCollectionFilters(category: () => CollectionCategory) {
  const filters = reactive(defaults())
  const mediaType = computed(() =>
    category() === 'all'
      ? filters.category
      : (mediaCategories.find((entry) => entry.id === category())?.value ?? ''),
  )
  const active = computed(() => Object.values(filters).some((value) => value !== ''))
  function reset() {
    Object.assign(filters, defaults())
  }
  watch(category, reset, { flush: 'sync' })
  watch(
    mediaType,
    () => {
      Object.assign(filters, { ...defaults(), category: filters.category })
    },
    { flush: 'sync' },
  )

  function valueMatches(value: number | null | undefined, filter: ValueFilter) {
    return filter === '' || (filter === 'unknown' ? value == null : value === filter)
  }

  function matches(item: CollectionItem) {
    if (
      filters.artist &&
      (item.mediaType !== 5 || musicArtistKey(item.music?.artist) !== filters.artist)
    )
      return false
    if (
      filters.baseGame &&
      (item.mediaType !== 4 ||
        !boardGameParents(item).some((game) => baseGameFilterKey(game) === filters.baseGame))
    )
      return false
    for (const kind of ['genres', 'topics', 'mechanics'] as ClassificationKind[]) {
      const filter = filters[kind]
      if (!filter) continue
      const terms = itemClassificationTerms(item, kind, 'en')
      if (filter === 'unknown' ? terms.length > 0 : !terms.some((term) => term.key === filter))
        return false
    }
    if (
      filters.userRating !== '' &&
      (filters.userRating === 'unrated'
        ? item.userRating != null
        : item.userRating == null || item.userRating < filters.userRating)
    )
      return false
    if (
      filters.group &&
      !itemCatalogGroups(item).some((group) => catalogGroupKey(group) === filters.group)
    )
      return false
    return itemVersions(item).some(
      (version) =>
        (filters.loanStatus !== 'loaned' ||
          item.loans?.some((loan) => loan.versionId === version.id)) &&
        matchesVersion({ ...item, ...version, id: item.id }),
    )
  }

  function matchesVersion(item: CollectionItem) {
    if (mediaType.value !== '' && item.mediaType !== mediaType.value) return false
    if (filters.format !== '') {
      if (
        item.mediaType !== 1 &&
        item.mediaType !== 2 &&
        item.mediaType !== 5 &&
        item.mediaType !== 6
      )
        return false
      const formats = versionFormats(item)
      if (!formats.some((format) => valueMatches(format, filters.format))) return false
    }
    if (filters.collectionType !== '') {
      if (item.mediaType === 2) {
        const matchesType =
          filters.collectionType === 'completeBox'
            ? !!item.isCompleteBox
            : filters.collectionType === 'single' && hasIndividualSeasons(item)
        if (item.isCollection || !matchesType) return false
      } else if (item.mediaType === 1) {
        if (
          filters.collectionType === 'completeBox' ||
          !!item.isCollection !== (filters.collectionType === 'collection')
        )
          return false
      } else return false
    }
    if (
      filters.platform !== '' &&
      (item.mediaType !== 3 || !valueMatches(item.platform, filters.platform))
    )
      return false
    if (filters.store !== '') {
      const store = item.isPhysical ? null : item.store
      if (
        item.mediaType !== 3 ||
        (filters.store === 'none' ? store != null : store !== filters.store)
      )
        return false
    }
    if (
      filters.copyType !== '' &&
      (item.mediaType !== 3 ||
        (filters.copyType === 'unknown'
          ? item.isPhysical != null
          : item.isPhysical !== (filters.copyType === 'physical')))
    )
      return false
    if (
      filters.gameType !== '' &&
      (item.mediaType !== 4 || !valueMatches(item.mediaFormat, filters.gameType))
    )
      return false
    if (
      filters.boardKind !== '' &&
      (item.mediaType !== 4 || !valueMatches(boardGameKind(item), filters.boardKind))
    )
      return false
    return true
  }
  return { filters, mediaType, active, reset, matches }
}
