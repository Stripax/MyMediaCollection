<script setup lang="ts">
import BookImportDialog from './BookImportDialog.vue'
import GoogleBooksAttribution from './GoogleBooksAttribution.vue'
import '../style/collection-actions.css'
import CollectionInfoDialog from './CollectionInfoDialog.vue'
import CollectionFilters from './CollectionFilters.vue'
import CollectionPagination from './CollectionPagination.vue'
import {
  useCollectionFilters,
  type CollectionFilters as FilterValues,
} from '../composables/useCollectionFilters'
import { baseGameFilterKey } from '../models/baseGameFilter'
import FilterTag from './FilterTag.vue'
import { computed, nextTick, onBeforeUnmount, ref, watch, type ComponentPublicInstance } from 'vue'
import { useI18n } from 'vue-i18n'
import CollectionItemDialog from './CollectionItemDialog.vue'
import DeleteCollectionItemDialog from './DeleteCollectionItemDialog.vue'
import TmdbImportDialog from './TmdbImportDialog.vue'
import TmdbAttribution from './TmdbAttribution.vue'
import { displayItemName, searchableItemNames } from '../models/itemNames'
import {
  itemSourceUrl,
  itemCoverUrl,
  itemSourceName,
  itemSourceTooltip,
} from '../models/itemSources'
import CatalogImportDialog from './CatalogImportDialog.vue'
import BggImportDialog from './BggImportDialog.vue'
import BggAttribution from './BggAttribution.vue'
import DiscogsAttribution from './DiscogsAttribution.vue'
import ToolbarTooltip from './ToolbarTooltip.vue'
import GamePlatformBadge from './GamePlatformBadge.vue'
import GameCopyTypeBadges from './GameCopyTypeBadges.vue'
import MediaFormatBadges from './MediaFormatBadges.vue'
import CatalogGroupBadges from './CatalogGroupBadges.vue'
import CatalogGroupActions from './CatalogGroupActions.vue'
import { useLoanList } from '../composables/useLoanList'
import ToolbarIcon from './ToolbarIcon.vue'
import CollectionRatings from './CollectionRatings.vue'
import CollectionTagScroller from './CollectionTagScroller.vue'
import HiddenTagSummary from './HiddenTagSummary.vue'
import GenreBadges from './GenreBadges.vue'
import { musicArtistTerms } from '../models/music'
import { visibleArtistTags } from '../composables/useTagSettings'
import { classificationOptions } from '../models/classifications'
import { catalogGroupKey, itemCatalogGroups, type CatalogGroup } from '../models/catalogGroups'
import IgdbImportDialog from './IgdbImportDialog.vue'
import IgdbAttribution from './IgdbAttribution.vue'
import {
  itemVersions,
  mediaCategories,
  boardGameFormats,
  type CollectionCategory,
  type CollectionPageSize,
  type CollectionItem,
  type BoardGameReference,
  boardGameKind,
  boardGameParents,
} from '../models/collection'

const props = defineProps<{
  items: CollectionItem[]
  category: CollectionCategory
  loading: boolean
  error: boolean
}>()
const emit = defineEmits<{
  retry: []
  changed: []
  'category-selected': [category: CollectionCategory]
}>()
const searchQuery = ref('')
const searchInput = ref<HTMLInputElement | null>(null)
function clearSearch() {
  searchQuery.value = ''
  searchInput.value?.focus({ preventScroll: true })
}
function readPageSize(): CollectionPageSize {
  try {
    const saved = localStorage.getItem('mmc-page-size')
    if (saved === 'all') return 'all'
    if (saved === '10' || saved === '20' || saved === '30' || saved === '50')
      return Number(saved) as CollectionPageSize
  } catch {
    // Keep pagination usable when browser storage is unavailable.
  }
  return 10
}
const pageSize = ref<CollectionPageSize>(readPageSize())
const currentPage = ref(1)
const tableCategory = ref(props.category)
const rowsChanging = ref(false)
const leavingRows = new Set<Element>()
let disposed = false
function finishRowsChange() {
  if (disposed || !rowsChanging.value || leavingRows.size) return
  tableCategory.value = props.category
  rowsChanging.value = false
}
function startRowsChange() {
  rowsChanging.value = true
  clearHighlights()
  cancelRowMoves()
  // A synchronous page watcher can run before Vue queues the table render.
  // Wait for that render to register its leaving rows before entering a new page.
  void nextTick(() => nextTick(finishRowsChange))
}
watch(
  () => props.category,
  () => {
    currentPage.value = 1
    startRowsChange()
  },
  { flush: 'sync' },
)
onBeforeUnmount(() => {
  disposed = true
  leavingRows.clear()
})
const {
  filters,
  mediaType: filterMediaType,
  active: filtersActive,
  reset: resetFilters,
  matches: matchesFilters,
} = useCollectionFilters(() => props.category)
function toggleTag<K extends keyof FilterValues>(field: K, value: FilterValues[K]) {
  filters[field] = filters[field] === value ? ('' as FilterValues[K]) : value
}
function platformTagSelected(
  platform: number | null | undefined,
  store: number | null | undefined,
) {
  return filters.platform === (platform ?? 'unknown') && (store == null || filters.store === store)
}
function togglePlatformTag(platform: number | null | undefined, store: number | null | undefined) {
  const selected = platformTagSelected(platform, store)
  filters.platform = selected ? '' : (platform ?? 'unknown')
  if (store != null) filters.store = selected ? '' : store
}
const availableBaseGames = computed(() =>
  [
    ...new Map(
      props.items
        .filter((item) => item.mediaType === 4)
        .flatMap(boardGameParents)
        .map((game) => [
          baseGameFilterKey(game),
          { value: baseGameFilterKey(game), label: game.name },
        ]),
    ).values(),
  ].sort((a, b) => a.label.localeCompare(b.label, locale.value)),
)
const loanList = useLoanList()
function loanTooltip(item: CollectionItem) {
  const borrower = [...new Set(item.loans?.map((loan) => loan.borrower) ?? [])].join(', ')
  return t('loans.itemTooltip', { borrower })
}
const selectedGroup = ref<CatalogGroup | null>(null)
const groupItemId = ref<number | null>(null)
const groupEditor = ref<InstanceType<typeof CollectionItemDialog> | null>(null)
const groupItems = computed(() =>
  props.items.filter(
    (item) =>
      selectedGroup.value &&
      itemCatalogGroups(item).some(
        (group) => catalogGroupKey(group) === catalogGroupKey(selectedGroup.value!),
      ),
  ),
)
const groupItem = computed(
  () => groupItems.value.find((item) => item.id === groupItemId.value) ?? groupItems.value[0],
)
const availableGroups = computed(() => {
  const groups = props.items
    .filter((item) => filterMediaType.value === '' || item.mediaType === filterMediaType.value)
    .flatMap(itemCatalogGroups)
  return [...new Map(groups.map((group) => [catalogGroupKey(group), group])).values()].sort(
    (a, b) => a.name.localeCompare(b.name, locale.value),
  )
})
const availableClassifications = computed(() => ({
  genres: classificationOptions(props.items, 'genres', locale.value, filterMediaType.value),
  topics: classificationOptions(props.items, 'topics', locale.value, filterMediaType.value),
  mechanics: classificationOptions(props.items, 'mechanics', locale.value, filterMediaType.value),
}))
const availableArtists = computed(() =>
  [
    ...new Map(
      props.items
        .filter((item) => item.mediaType === 5)
        .flatMap((item) =>
          musicArtistTerms(item.music).map((artist) => [artist.value, artist.label] as const),
        ),
    ),
  ]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label, locale.value)),
)
async function openGroup(group: CatalogGroup, trigger: HTMLElement, itemId: number) {
  selectedGroup.value = group
  groupItemId.value = itemId
  await nextTick()
  groupEditor.value?.openEditor(trigger)
}
const tableElement = ref<HTMLTableElement | null>(null)
const highlights = new Map<number, { row: HTMLElement; timer: ReturnType<typeof setTimeout> }>()
const editedFields: (keyof CollectionItem)[] = [
  'userRating',
  'name',
  'versions',
  'mediaFormat',
  'platform',
  'store',
  'isPhysical',
  'info',
  'updatedAt',
  'isCompleteBox',
  'ownedSeasons',
  'boardGameKind',
  'baseGames',
  'isCollection',
  'collectionContents',
]

function clearHighlight(id: number) {
  const highlight = highlights.get(id)
  if (!highlight) return
  clearTimeout(highlight.timer)
  highlight.row.classList.remove('collection-row-updated')
  highlights.delete(id)
}

function clearHighlights() {
  for (const id of highlights.keys()) clearHighlight(id)
}

watch(
  () => props.items,
  (items, previous) => {
    const previousItems = new Map(previous.map((item) => [item.id, item]))
    for (const id of highlights.keys())
      if (!items.some((item) => item.id === id)) clearHighlight(id)
    for (const item of items) {
      const before = previousItems.get(item.id)
      if (
        !before ||
        JSON.stringify(editedFields.map((field) => before[field])) ===
          JSON.stringify(editedFields.map((field) => item[field]))
      )
        continue
      const row = tableElement.value?.querySelector<HTMLElement>(
        `tbody tr[data-item-id="${item.id}"]`,
      )
      if (!row || row.hasAttribute('aria-hidden')) continue
      clearHighlight(item.id)
      // Restart the pulse even when the same item is saved again during its highlight.
      void row.offsetWidth
      row.classList.add('collection-row-updated')
      highlights.set(item.id, { row, timer: setTimeout(() => clearHighlight(item.id), 1800) })
    }
  },
  { flush: 'post' },
)
watch(() => props.category, clearHighlights, { flush: 'sync' })
onBeforeUnmount(clearHighlights)
const editors = new Map<number, InstanceType<typeof CollectionItemDialog>>()
const linkedEditor = ref<InstanceType<typeof CollectionItemDialog> | null>(null)
const linkedItemId = ref<number | null>(null)
const linkedItem = computed(() => props.items.find((item) => item.id === linkedItemId.value))
const ownedBggGames = computed(() => {
  const games = new Map<number, CollectionItem>()
  for (const item of props.items) {
    if (item.mediaType === 4 && item.bggId && !games.has(item.bggId)) games.set(item.bggId, item)
  }
  return games
})

function ownedRequiredGame(game: BoardGameReference) {
  return game.collectionItemId
    ? props.items.find((item) => item.id === game.collectionItemId && item.mediaType === 4)
    : game.bggId
      ? ownedBggGames.value.get(game.bggId)
      : undefined
}

async function editRequiredGame(game: BoardGameReference, event: MouseEvent) {
  const item = ownedRequiredGame(game)
  if (!item) return
  const target = event.currentTarget as HTMLElement
  linkedItemId.value = item.id
  await nextTick()
  linkedEditor.value?.openEditor(target)
}

async function editGroupItem(id: number, target: HTMLElement) {
  linkedItemId.value = id
  await nextTick()
  linkedEditor.value?.openEditor(target)
}

function setEditor(id: number, editor: Element | ComponentPublicInstance | null) {
  if (editor) editors.set(id, editor as InstanceType<typeof CollectionItemDialog>)
  else editors.delete(id)
}

function editItem(id: number, event: MouseEvent) {
  editors.get(id)?.openEditor(event.currentTarget as HTMLButtonElement)
}
const normalizedQuery = computed(() => searchQuery.value.trim().normalize('NFC').toLowerCase())

function requiredGameTags(item: CollectionItem) {
  return boardGameParents(item).filter((game) => game.name?.trim())
}

function itemChanged() {
  emit('changed')
}
const { t, locale } = useI18n({ useScope: 'global' })
const nameSort = ref<'ascending' | 'descending' | null>(null)
const categorySort = ref<'ascending' | 'descending' | null>(null)
const ratingSort = ref<{ kind: 'provider' | 'own'; direction: 'ascending' | 'descending' } | null>(
  null,
)
function ratingSortAction(kind: 'provider' | 'own') {
  const next =
    ratingSort.value?.kind !== kind
      ? 'Descending'
      : ratingSort.value.direction === 'descending'
        ? 'Ascending'
        : 'Default'
  return t(`ratings.sort${kind === 'provider' ? 'Provider' : 'Own'}${next}`)
}
function toggleRatingSort(kind: 'provider' | 'own') {
  nameSort.value = null
  categorySort.value = null
  ratingSort.value =
    ratingSort.value?.kind !== kind
      ? { kind, direction: 'descending' }
      : ratingSort.value.direction === 'descending'
        ? { kind, direction: 'ascending' }
        : null
}
const nextCategorySortAction = computed(() =>
  categorySort.value === 'ascending'
    ? 'collection.sortCategoryDescending'
    : categorySort.value === 'descending'
      ? 'collection.sortCategoryDefault'
      : 'collection.sortCategoryAscending',
)
watch(
  () => props.category,
  (category) => {
    if (category !== 'all') categorySort.value = null
  },
)
const nextNameSortAction = computed(() =>
  nameSort.value === 'ascending'
    ? 'collection.sortNameDescending'
    : nameSort.value === 'descending'
      ? 'collection.sortNameDefault'
      : 'collection.sortNameAscending',
)
const sortCollator = computed(
  () =>
    new Intl.Collator(locale.value.startsWith('fi') ? 'fi-FI' : 'en-US', {
      sensitivity: 'base',
      numeric: true,
    }),
)
function toggleNameSort() {
  ratingSort.value = null
  categorySort.value = null
  nameSort.value =
    nameSort.value === 'ascending'
      ? 'descending'
      : nameSort.value === 'descending'
        ? null
        : 'ascending'
}
function toggleCategorySort() {
  ratingSort.value = null
  nameSort.value = null
  categorySort.value =
    categorySort.value === 'ascending'
      ? 'descending'
      : categorySort.value === 'descending'
        ? null
        : 'ascending'
}
const filteredItems = computed(() => {
  const filtered = props.items.filter(
    (item) =>
      matchesFilters(item) &&
      searchableItemNames(item).some((name) =>
        name.normalize('NFC').toLowerCase().includes(normalizedQuery.value),
      ),
  )
  if (ratingSort.value) {
    const { kind, direction } = ratingSort.value
    const score = (item: CollectionItem) => {
      if (kind === 'own') return item.userRating ?? null
      const rating =
        item.mediaType === 6
          ? item.book?.ratings
          : item.mediaType === 5
            ? item.music?.ratings
            : item.sourceMetadata?.ratings
      return rating?.average != null && rating.scale > 0 ? rating.average / rating.scale : null
    }
    return filtered.sort((a, b) => {
      const first = score(a),
        second = score(b)
      if (first === null) return second === null ? 0 : 1
      if (second === null) return -1
      if (Math.abs(first - second) < 1e-10) return 0
      return (direction === 'ascending' ? 1 : -1) * (first - second)
    })
  }
  const sort = nameSort.value ?? categorySort.value
  if (!sort) return filtered
  const direction = sort === 'ascending' ? 1 : -1
  return filtered.sort(
    (first, second) =>
      direction *
      sortCollator.value.compare(
        categorySort.value ? categoryLabel(first.mediaType) : displayItemName(first, locale.value),
        categorySort.value
          ? categoryLabel(second.mediaType)
          : displayItemName(second, locale.value),
      ),
  )
})

const pageCount = computed(() =>
  pageSize.value === 'all'
    ? 1
    : Math.max(1, Math.ceil(filteredItems.value.length / pageSize.value)),
)
const visibleItems = computed(() => {
  if (rowsChanging.value) return []
  if (pageSize.value === 'all') return filteredItems.value
  const start = (currentPage.value - 1) * pageSize.value
  return filteredItems.value.slice(start, start + pageSize.value)
})
function changePage(page: number) {
  currentPage.value = Math.max(1, Math.min(page, pageCount.value))
}
watch(currentPage, startRowsChange, { flush: 'sync' })
watch(pageSize, () => {
  try {
    localStorage.setItem('mmc-page-size', String(pageSize.value))
  } catch {
    // The selection still applies for this visit.
  }
  currentPage.value = 1
  startRowsChange()
})
watch([normalizedQuery, () => ({ ...filters }), nameSort, categorySort, ratingSort], () => {
  currentPage.value = 1
})
watch(pageCount, (count) => {
  if (currentPage.value > count) currentPage.value = count
})

function categoryLabel(mediaType: number) {
  const category = mediaCategories.find((category) => category.value === mediaType)
  return t(category?.label ?? 'collection.unknown')
}

function openCategory(mediaType: number) {
  const category = mediaCategories.find((category) => category.value === mediaType)
  if (category) emit('category-selected', category.id)
}

function categoryTooltip(mediaType: number) {
  const category = mediaCategories.find((category) => category.value === mediaType)
  return category ? t(`collection.showCategory.${category.id}`) : ''
}

function formatLabel(item: CollectionItem) {
  const format = boardGameFormats.find((format) => format.value === item.mediaFormat)
  return item.mediaType === 4 && format ? t(format.label) : null
}

// Keep leaving rows in normal table flow until their slide finishes.
const leavePositions = new WeakMap<Element, Map<HTMLElement, DOMRect>>()
const leaveListeners = new WeakMap<Element, (event: Event) => void>()
const rowMoves = new Map<HTMLElement, Animation>()

function cancelRowMoves() {
  for (const animation of rowMoves.values()) animation.cancel()
  rowMoves.clear()
}
watch(() => props.category, cancelRowMoves, { flush: 'sync' })
onBeforeUnmount(cancelRowMoves)

function prepareRowLeave(element: Element) {
  leavingRows.add(element)
  const row = element as HTMLTableRowElement
  const siblings = Array.from(row.parentElement?.children ?? []) as HTMLElement[]
  const capturePositions = () =>
    leavePositions.set(
      row,
      new Map(
        siblings
          .filter(
            (sibling) =>
              sibling !== row && sibling.isConnected && !sibling.hasAttribute('aria-hidden'),
          )
          .map((sibling) => [sibling, sibling.getBoundingClientRect()]),
      ),
    )
  capturePositions()
  // Refresh positions before Vue removes the row, including any concurrent moves.
  const listener = (event: Event) => {
    if (event.target === row) capturePositions()
  }
  leaveListeners.set(row, listener)
  row.addEventListener('transitionend', listener, true)
  row.inert = true
  row.setAttribute('aria-hidden', 'true')
}

function finishRowLeave(element: Element) {
  leavingRows.delete(element)
  void nextTick(finishRowsChange)
  const row = element as HTMLTableRowElement
  const positions = leavePositions.get(row)
  const listener = leaveListeners.get(row)
  if (listener) row.removeEventListener('transitionend', listener, true)
  leaveListeners.delete(row)
  leavePositions.delete(row)
  row.inert = false
  row.removeAttribute('aria-hidden')
  // A cancelled filter transition leaves the row in place.
  if (
    rowsChanging.value ||
    row.isConnected ||
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  )
    return
  for (const [sibling, previous] of positions ?? []) {
    if (!sibling.isConnected || typeof sibling.animate !== 'function') continue
    rowMoves.get(sibling)?.cancel()
    const difference = previous.top - sibling.getBoundingClientRect().top
    if (Math.abs(difference) < 1) continue
    const animation = sibling.animate(
      [{ transform: `translateY(${difference}px)` }, { transform: 'translateY(0)' }],
      { duration: 240, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    )
    rowMoves.set(sibling, animation)
    animation.onfinish = () => {
      if (rowMoves.get(sibling) === animation) rowMoves.delete(sibling)
    }
  }
}
</script>

<template>
  <section
    class="collection-section"
    :aria-label="t('collection.title')"
    :aria-busy="loading || rowsChanging"
  >
    <p class="collection-instructions">
      {{ t('collection.instructions', { action: t(`collection.add.${category}`) }) }}
    </p>
    <section class="collection-add-section" :aria-label="t('collection.addSectionTitle')">
      <h2 class="collection-section-heading">{{ t('collection.addSectionTitle') }}</h2>
      <div class="collection-toolbar">
        <CollectionItemDialog :category="category" :items="items" @saved="itemChanged" />
      </div>
    </section>
    <section
      class="collection-online-add-section"
      :aria-label="t('collection.onlineAddSectionTitle')"
    >
      <h2 class="collection-section-heading">{{ t('collection.onlineAddSectionTitle') }}</h2>
      <div class="collection-toolbar">
        <TmdbImportDialog
          v-if="category === 'all' || category === 'movies' || category === 'tvSeries'"
          :category="category"
          @saved="itemChanged"
        />
        <IgdbImportDialog
          v-if="category === 'all' || category === 'videoGames'"
          @saved="itemChanged"
        />
        <BggImportDialog
          v-if="category === 'all' || category === 'boardGames'"
          @saved="itemChanged"
        />
        <CatalogImportDialog
          v-if="category === 'all' || category === 'music'"
          category="music"
          source="discogs"
          @saved="itemChanged"
        />
        <BookImportDialog v-if="category === 'all' || category === 'books'" @saved="itemChanged" />
      </div>
    </section>
    <section class="collection-search-section" :aria-label="t('collection.searchSectionTitle')">
      <h2 class="collection-section-heading">{{ t('collection.searchSectionTitle') }}</h2>
      <CollectionFilters
        :model-value="filters"
        :all-categories="category === 'all'"
        :media-type="filterMediaType"
        :active="filtersActive"
        :groups="availableGroups"
        :classifications="availableClassifications"
        :base-games="availableBaseGames"
        :artists="availableArtists"
        @update:model-value="Object.assign(filters, $event)"
        @reset="resetFilters"
      >
        <template #search>
          <div class="collection-search">
            <label class="collection-search-field">
              <span>{{ t('collection.searchLabel') }}</span>
              <input
                ref="searchInput"
                v-model="searchQuery"
                type="search"
                autocomplete="off"
                :placeholder="t('collection.searchPlaceholder')"
              />
            </label>
            <ToolbarTooltip
              v-if="searchQuery"
              v-slot="{ describedby }"
              :text="t('collection.clearSearch')"
              class="collection-action-tooltip collection-search-clear-tooltip"
            >
              <button
                type="button"
                class="collection-search-clear"
                :aria-label="t('collection.clearSearch')"
                :aria-describedby="describedby"
                @click="clearSearch"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  aria-hidden="true"
                >
                  <path d="m6 6 12 12M6 18 18 6" />
                </svg>
              </button>
            </ToolbarTooltip>
          </div>
        </template>
      </CollectionFilters>
    </section>
    <p
      v-if="(normalizedQuery || filtersActive) && !rowsChanging && !loading && !error"
      aria-live="polite"
    >
      {{ t('collection.searchResults', { count: filteredItems.length }) }}
    </p>
    <p v-if="loading" role="status">{{ t('collection.loading') }}</p>
    <div v-if="error" class="collection-error">
      <p role="alert">{{ t('collection.loadError') }}</p>
      <button type="button" :disabled="loading" @click="$emit('retry')">
        {{ t('collection.retry') }}
      </button>
    </div>
    <div
      class="collection-table-scroll"
      role="region"
      :aria-label="t('collection.title')"
      tabindex="0"
    >
      <table
        ref="tableElement"
        class="collection-table"
        :data-category="tableCategory"
        :aria-label="t('collection.title')"
      >
        <thead>
          <tr>
            <th scope="col" :aria-sort="nameSort ?? 'none'">
              <ToolbarTooltip
                v-slot="{ describedby }"
                :text="t(nextNameSortAction)"
                class="collection-sort-tooltip"
              >
                <button
                  type="button"
                  class="collection-sort-button"
                  :aria-label="t(nextNameSortAction)"
                  :aria-describedby="describedby"
                  @click="toggleNameSort"
                >
                  {{ t('itemForm.name') }}
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.75"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path v-if="nameSort === 'ascending'" d="m6 15 6-6 6 6" />
                    <path v-else-if="nameSort === 'descending'" d="m6 9 6 6 6-6" />
                    <path v-else d="m8 9 4-4 4 4m-8 6 4 4 4-4" />
                  </svg>
                </button>
              </ToolbarTooltip>
            </th>
            <th
              scope="col"
              class="collection-ratings-column"
              :aria-sort="ratingSort?.direction ?? 'none'"
            >
              <span class="rating-sort-heading"
                >{{ t('ratings.title') }}
                <ToolbarTooltip
                  v-for="kind in ['provider', 'own'] as const"
                  :key="kind"
                  v-slot="{ describedby }"
                  :text="ratingSortAction(kind)"
                  class="collection-sort-tooltip rating-sort-tooltip"
                >
                  <button
                    type="button"
                    class="rating-sort-button"
                    :data-rating-sort="kind"
                    :aria-label="ratingSortAction(kind)"
                    :aria-describedby="describedby"
                    :aria-pressed="ratingSort?.kind === kind"
                    @click="toggleRatingSort(kind)"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.75"
                      aria-hidden="true"
                    >
                      <template v-if="kind === 'provider'">
                        <circle cx="12" cy="12" r="9" />
                        <ellipse cx="12" cy="12" rx="4" ry="9" />
                        <path d="M3 12h18" />
                      </template>
                      <template v-else>
                        <circle cx="12" cy="7" r="4" />
                        <path d="M4 22v-3a8 8 0 0 1 16 0v3" />
                      </template>
                    </svg>
                    <svg
                      v-if="ratingSort?.kind === kind"
                      class="rating-sort-direction"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      aria-hidden="true"
                    >
                      <path
                        :d="ratingSort.direction === 'ascending' ? 'm6 15 6-6 6 6' : 'm6 9 6 6 6-6'"
                      />
                    </svg>
                  </button>
                </ToolbarTooltip>
              </span>
            </th>
            <th
              v-if="tableCategory === 'all'"
              class="collection-category"
              scope="col"
              :aria-sort="categorySort ?? 'none'"
            >
              <ToolbarTooltip
                v-slot="{ describedby }"
                :text="t(nextCategorySortAction)"
                class="collection-sort-tooltip"
              >
                <button
                  type="button"
                  class="collection-sort-button collection-category-sort-button"
                  :aria-label="t(nextCategorySortAction)"
                  :aria-describedby="describedby"
                  @click="toggleCategorySort"
                >
                  {{ t('collection.category') }}
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.75"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path v-if="categorySort === 'ascending'" d="m6 15 6-6 6 6" />
                    <path v-else-if="categorySort === 'descending'" d="m6 9 6 6 6-6" />
                    <path v-else d="m8 9 4-4 4 4m-8 6 4 4 4-4" />
                  </svg>
                </button>
              </ToolbarTooltip>
            </th>
            <th scope="col">{{ t('collection.actions') }}</th>
          </tr>
        </thead>
        <TransitionGroup
          tag="tbody"
          name="collection-row"
          @before-leave="prepareRowLeave"
          @after-leave="finishRowLeave"
          @leave-cancelled="finishRowLeave"
        >
          <tr
            v-for="item in visibleItems"
            :key="item.id"
            :data-item-id="item.id"
            class="collection-item-row"
          >
            <td>
              <div class="collection-name-content">
                <ToolbarTooltip
                  v-if="itemCoverUrl(item)"
                  v-slot="{ describedby }"
                  :text="t(itemSourceTooltip(item))"
                  :disabled="!itemSourceUrl(item)"
                  class="cover-tooltip collection-cover-tooltip"
                >
                  <component
                    :is="itemSourceUrl(item) ? 'a' : 'span'"
                    :aria-describedby="describedby"
                    :href="itemSourceUrl(item)"
                    :target="itemSourceUrl(item) ? '_blank' : undefined"
                    :rel="itemSourceUrl(item) ? 'noopener noreferrer' : undefined"
                    :aria-label="
                      itemSourceUrl(item)
                        ? t('sourceMetadata.openSource', {
                            name: displayItemName(item, locale),
                            source: itemSourceName(item),
                          })
                        : undefined
                    "
                    class="collection-cover-link"
                  >
                    <img
                      :src="itemCoverUrl(item)!"
                      alt=""
                      class="collection-poster"
                      width="48"
                      height="72"
                      loading="lazy"
                    />
                  </component>
                </ToolbarTooltip>
                <span v-else class="collection-cover-placeholder" aria-hidden="true" />
                <div class="collection-name-label">
                  <div class="collection-name-heading">
                    <button
                      type="button"
                      class="collection-name-button"
                      :title="displayItemName(item, locale)"
                      :aria-label="
                        t('collection.editItem', { name: displayItemName(item, locale) })
                      "
                      aria-haspopup="dialog"
                      @click="editItem(item.id, $event)"
                    >
                      {{ displayItemName(item, locale) }}
                    </button>
                    <ToolbarTooltip
                      v-if="item.loans?.length"
                      v-slot="{ describedby }"
                      :text="loanTooltip(item)"
                      portal
                    >
                      <button
                        type="button"
                        class="collection-loan-button"
                        :aria-label="loanTooltip(item)"
                        :aria-describedby="describedby"
                        aria-haspopup="dialog"
                        @click="loanList.show(item.id)"
                      >
                        <ToolbarIcon name="hand" />
                      </button>
                    </ToolbarTooltip>
                    <CatalogGroupActions
                      :groups="itemCatalogGroups(item)"
                      @select="(group, trigger) => openGroup(group, trigger, item.id)"
                    />
                  </div>
                  <CollectionTagScroller>
                    <MediaFormatBadges
                      v-if="
                        item.mediaType === 1 ||
                        item.mediaType === 2 ||
                        item.mediaType === 5 ||
                        item.mediaType === 6
                      "
                      :item="item"
                      :filters="filters"
                      @select="toggleTag"
                    />
                    <template v-if="item.mediaType === 5">
                      <FilterTag
                        v-for="artist in visibleArtistTags(item.music)"
                        :key="artist.value"
                        class="music-artist-badge"
                        :name="artist.label"
                        :data-artist="artist.value"
                        :data-artist-scope="artist.trackOnly ? 'track' : 'release'"
                        :aria-label="`${t(artist.trackOnly ? 'music.trackArtist' : 'music.artist')}: ${artist.label}`"
                        :tooltip="
                          filters.artist === artist.value
                            ? t('music.clearArtist')
                            : t(artist.trackOnly ? 'music.showTrackArtist' : 'music.showArtist', {
                                name: artist.label,
                              })
                        "
                        :selected="filters.artist === artist.value"
                        @select="toggleTag('artist', artist.value)"
                      />
                    </template>
                    <div v-if="item.mediaType === 3" class="collection-platform-badges">
                      <GamePlatformBadge
                        v-for="version in itemVersions(item)"
                        :key="version.id"
                        :platform="version.platform"
                        :store="version.isPhysical ? null : version.store"
                        :selected="
                          platformTagSelected(
                            version.platform,
                            version.isPhysical ? null : version.store,
                          )
                        "
                        @select="
                          togglePlatformTag(
                            version.platform,
                            version.isPhysical ? null : version.store,
                          )
                        "
                      />
                    </div>
                    <GameCopyTypeBadges
                      v-if="item.mediaType === 3"
                      :item="item"
                      :selected="filters.copyType"
                      @select="toggleTag('copyType', $event)"
                    />
                    <CatalogGroupBadges
                      :groups="itemCatalogGroups(item)"
                      :selected="filters.group"
                      @filter="toggleTag('group', $event)"
                    />
                    <GenreBadges
                      :item="item"
                      :selected="filters.genres"
                      @select="toggleTag('genres', $event)"
                    />
                    <div v-if="item.mediaType === 4" class="bgg-item-badges">
                      <FilterTag
                        v-if="formatLabel(item)"
                        class="bgg-format-badge"
                        :data-game-format="item.mediaFormat"
                        :aria-label="`${t('itemForm.gameType')}: ${formatLabel(item)}`"
                        :name="formatLabel(item) ?? ''"
                        :selected="filters.gameType === (item.mediaFormat ?? 'unknown')"
                        @select="toggleTag('gameType', item.mediaFormat ?? 'unknown')"
                      />
                      <FilterTag
                        v-if="boardGameKind(item) !== undefined"
                        :class="
                          boardGameKind(item) === 2
                            ? 'bgg-expansion-badge'
                            : boardGameKind(item) === 1
                              ? 'bgg-base-game-badge'
                              : 'bgg-other-game-badge'
                        "
                        :name="
                          t(
                            boardGameKind(item) === 2
                              ? 'bgg.expansion'
                              : boardGameKind(item) === 1
                                ? 'bgg.baseGame'
                                : 'common.other',
                          )
                        "
                        :selected="filters.boardKind === boardGameKind(item)"
                        @select="toggleTag('boardKind', boardGameKind(item) ?? 'unknown')"
                      />
                      <template v-if="boardGameKind(item) === 2 || boardGameKind(item) === 99">
                        <span
                          v-for="game in requiredGameTags(item)"
                          :key="game.collectionItemId ?? game.bggId ?? game.name"
                          class="bgg-required-game-entry"
                        >
                          <FilterTag
                            class="bgg-required-game-badge"
                            :name="game.name"
                            :selected="filters.baseGame === baseGameFilterKey(game)"
                            @select="toggleTag('baseGame', baseGameFilterKey(game))"
                          />
                          <ToolbarTooltip
                            v-if="ownedRequiredGame(game) || game.bggId"
                            v-slot="{ describedby }"
                            :text="
                              ownedRequiredGame(game)
                                ? t('collection.editItem', { name: game.name })
                                : t('sourceMetadata.openSource', { name: game.name, source: 'BGG' })
                            "
                            portal
                          >
                            <component
                              :is="ownedRequiredGame(game) ? 'button' : 'a'"
                              class="tag-details-button bgg-required-game-open"
                              :aria-describedby="describedby"
                              :type="ownedRequiredGame(game) ? 'button' : undefined"
                              :href="
                                ownedRequiredGame(game) || !game.bggId
                                  ? undefined
                                  : `https://boardgamegeek.com/boardgame/${game.bggId}`
                              "
                              :target="
                                ownedRequiredGame(game) || !game.bggId ? undefined : '_blank'
                              "
                              :rel="
                                ownedRequiredGame(game) || !game.bggId
                                  ? undefined
                                  : 'noopener noreferrer'
                              "
                              :aria-haspopup="ownedRequiredGame(game) ? 'dialog' : undefined"
                              :aria-label="
                                ownedRequiredGame(game)
                                  ? t('collection.editItem', { name: game.name })
                                  : game.bggId
                                    ? t('sourceMetadata.openSource', {
                                        name: game.name,
                                        source: 'BGG',
                                      })
                                    : undefined
                              "
                              @click="editRequiredGame(game, $event)"
                              ><svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="1.75"
                                aria-hidden="true"
                              >
                                <circle cx="12" cy="12" r="9" />
                                <path d="M12 11v6m0-10v1" /></svg
                            ></component>
                          </ToolbarTooltip>
                        </span>
                      </template>
                    </div>
                    <HiddenTagSummary :item="item" />
                  </CollectionTagScroller>
                </div>
              </div>
            </td>
            <td class="collection-ratings-column"><CollectionRatings :item="item" /></td>
            <td v-if="tableCategory === 'all'" class="collection-category">
              <ToolbarTooltip
                v-if="mediaCategories.some((category) => category.value === item.mediaType)"
                v-slot="{ describedby }"
                :text="categoryTooltip(item.mediaType)"
                class="collection-action-tooltip collection-category-tooltip"
              >
                <button
                  type="button"
                  class="collection-category-button"
                  :aria-describedby="describedby"
                  @click="openCategory(item.mediaType)"
                >
                  {{ categoryLabel(item.mediaType) }}
                </button>
              </ToolbarTooltip>
              <span v-else>{{ categoryLabel(item.mediaType) }}</span>
            </td>
            <td class="collection-actions-cell">
              <div class="collection-row-actions">
                <CollectionInfoDialog :item="item" />
                <CollectionItemDialog
                  :ref="(editor) => setEditor(item.id, editor)"
                  :item="item"
                  :items="items"
                  @saved="itemChanged"
                />
                <DeleteCollectionItemDialog :item="item" @deleted="itemChanged" />
              </div>
            </td>
          </tr>
          <tr v-if="!visibleItems.length && !rowsChanging && !loading && !error" key="empty">
            <td :colspan="tableCategory === 'all' ? 4 : 3" class="collection-empty">
              {{
                t(
                  normalizedQuery || filtersActive
                    ? 'collection.noMatches'
                    : tableCategory === 'all'
                      ? 'collection.empty'
                      : 'collection.emptyCategory',
                )
              }}
            </td>
          </tr>
        </TransitionGroup>
      </table>
    </div>
    <CollectionPagination
      v-if="filteredItems.length && !error"
      :page="currentPage"
      :page-count="pageCount"
      v-model:page-size="pageSize"
      :total="filteredItems.length"
      :disabled="loading"
      @change="changePage"
    />
    <CollectionItemDialog
      v-if="linkedItem"
      :key="linkedItem.id"
      ref="linkedEditor"
      :item="linkedItem"
      :items="items"
      hide-trigger
      @saved="itemChanged"
    />
    <TmdbAttribution v-if="filteredItems.some((item) => item.tmdbId)" />
    <CollectionItemDialog
      v-if="selectedGroup && groupItem"
      ref="groupEditor"
      :item="groupItem"
      :items="items"
      :group="selectedGroup"
      :related-items="groupItems"
      hide-trigger
      @select-related="groupItemId = $event"
      @edit-item="editGroupItem"
      @closed="selectedGroup = null"
      @saved="itemChanged"
    />
    <IgdbAttribution v-if="filteredItems.some((item) => item.igdbId)" />
    <BggAttribution v-if="filteredItems.some((item) => item.bggId)" />
    <DiscogsAttribution v-if="filteredItems.some((item) => item.music?.discogsId)" />
    <GoogleBooksAttribution v-if="filteredItems.some((item) => item.book?.googlebooksId)" />
  </section>
</template>

<style src="../style/collection-table.css"></style>
