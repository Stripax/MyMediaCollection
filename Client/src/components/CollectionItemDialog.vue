<script setup lang="ts">
import { apiRequest, demoEnabled } from '../demo/transport'
import BookFields from './BookFields.vue'
import BookDetails from './BookDetails.vue'
import { emptyBook } from '../models/books'

import MusicFields from './MusicFields.vue'
import MusicDetails from './MusicDetails.vue'
import { emptyMusic } from '../models/music'
import SelectControl from './SelectControl.vue'
import type { WishlistEntry } from '../models/wishlist'
import { readCollectionDefaults } from '../models/collectionDefaults'
import StarRating from './StarRating.vue'
import TvFranchiseField from './TvFranchiseField.vue'
import ManualFranchiseField from './ManualFranchiseField.vue'
import BookSeriesNumberField from './BookSeriesNumberField.vue'
import LinkFranchiseItem from './LinkFranchiseItem.vue'
import CollectionDragHandle from './CollectionDragHandle.vue'
import { useCatalogGroupReorder } from '../composables/useCatalogGroupReorder'
import { catalogGroupKey, manualGroupTextKey } from '../models/catalogGroups'
import { useAnimatedHeight } from '../composables/useAnimatedHeight'
import DeleteCollectionVersionDialog from './DeleteCollectionVersionDialog.vue'
import { Dialog } from '@ark-ui/vue/dialog'
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import ToolbarTooltip from './ToolbarTooltip.vue'
import ToolbarIcon from './ToolbarIcon.vue'
import CollectionSourceDetails from './CollectionSourceDetails.vue'
import '../style/details-fade.css'
import '../style/catalog-groups.css'
import TvSeasonOwnership from './TvSeasonOwnership.vue'
import BoardGameFields from './BoardGameFields.vue'
import MediaCollectionContents from './MediaCollectionContents.vue'
import FadingCover from './FadingCover.vue'
import CoverPreview from './CoverPreview.vue'
import CatalogImportDialog from './CatalogImportDialog.vue'
import TmdbCollectionMovies from './TmdbCollectionMovies.vue'
import IgdbFranchiseGames from './IgdbFranchiseGames.vue'
import type { TmdbResult } from '../models/tmdb'
import type { IgdbResult } from '../models/igdb'
import { catalogPreviewItem } from '../models/catalogPreview'
import type {
  CatalogGroup,
  TvFranchiseSelection,
  ManualGroupSelection,
} from '../models/catalogGroups'
import { snackbarElements, useSnackbar } from '../composables/useSnackbar'
import {
  itemSourceUrl,
  itemCoverUrl,
  itemSourceName,
  itemSourceTooltip,
} from '../models/itemSources'
import { displayItemName } from '../models/itemNames'
import { itemNoticeKey } from '../models/itemNotices'
import { igdbPlatformOptions } from '../models/igdb'
import {
  itemVersions,
  versionFormats,
  mediaCategories as mediaTypes,
  mediaFormats,
  musicFormats,
  bookFormats,
  boardGameFormats,
  gamePlatforms,
  gameStoreOptions,
  pcPlatform,
  otherOption,
  type CollectionItem,
  type CollectionCategory,
  type OwnedSeason,
  type BoardGameReference,
  type CollectionContent,
  boardGameKind,
  boardGameParents,
} from '../models/collection'

const { t, locale } = useI18n({ useScope: 'global' })
const props = withDefaults(
  defineProps<{
    item?: CollectionItem
    category?: CollectionCategory
    hideTrigger?: boolean
    nested?: boolean
    items?: CollectionItem[]
    group?: CatalogGroup
    relatedItems?: CollectionItem[]
  }>(),
  { category: 'all', items: () => [], relatedItems: () => [] },
)
const emit = defineEmits<{
  saved: []
  closed: []
  'select-related': [id: number]
  'edit-item': [id: number, target: HTMLElement]
}>()
const {
  items: orderedRelatedItems,
  list: relatedList,
  draggedIndex: relatedDraggedIndex,
  dropIndex: relatedDropIndex,
  start: startRelatedDrag,
  over: overRelatedDrag,
  drop: dropRelated,
  end: endRelatedDrag,
  move: moveRelated,
} = useCatalogGroupReorder(
  () => props.relatedItems,
  () => (props.group ? `${catalogGroupKey(props.group)}:owned` : null),
  (item) => item.id,
  (a, b) =>
    a.mediaType === 6 && b.mediaType === 6
      ? (a.book?.seriesNumber ?? Number.MAX_SAFE_INTEGER) -
        (b.book?.seriesNumber ?? Number.MAX_SAFE_INTEGER)
      : 0,
)
const tvFranchise = ref<TvFranchiseSelection>({})
const manualGroups = ref<ManualGroupSelection[]>([])
const manualFranchiseField = ref<InstanceType<typeof ManualFranchiseField> | null>(null)
const catalogPreview = ref<CollectionItem | null>(null)
function previewCatalog(result: TmdbResult | IgdbResult) {
  if (saving.value || versionDialogOpen.value) return
  catalogPreview.value = catalogPreviewItem(result)
}
function catalogImported() {
  catalogPreview.value = null
  emit('saved')
}
const music = ref(emptyMusic())
const book = ref(emptyBook())
const form = reactive({ MediaType: 1, Name: '', MediaFormat: 1, Info: '' })
const userRating = ref<number | null>(null)
watch(
  () => form.MediaType,
  () => {
    if (!props.item) manualGroups.value = []
    if (form.MediaType === 6 && !bookFormats.some((option) => option.value === form.MediaFormat))
      form.MediaFormat = readCollectionDefaults().bookFormat ?? 11
    else if (
      form.MediaType === 5 &&
      !musicFormats.some((option) => option.value === form.MediaFormat)
    )
      form.MediaFormat = readCollectionDefaults().musicFormat ?? 7
    else if (
      [1, 2].includes(form.MediaType) &&
      !mediaFormats.some((option) => option.value === form.MediaFormat)
    )
      form.MediaFormat = readCollectionDefaults().mediaFormat
  },
)
const selectedVersion = ref(0)
const addingVersion = computed(() => !!props.item && selectedVersion.value === -1)
const canAddVersion = computed(() => !!props.item && [1, 2, 3, 6].includes(props.item.mediaType))
const versions = computed(() => (props.item ? itemVersions(props.item) : []))
const selectedOwnedVersion = computed(() =>
  versions.value.find((version) => version.id === selectedVersion.value),
)
const versionDialogOpen = ref(false)
const linkingGroup = ref(false)
function versionDeleted() {
  // Reopen from the refreshed item rather than retaining drafts for a removed version.
  open.value = false
  emit('saved')
}
function versionLabel(version: import('../models/collection').CollectionVersion) {
  if (props.item?.mediaType === 3) {
    const option = gamePlatforms.find((option) => option.value === version.platform)
    return option ? optionLabel(option) : '—'
  }
  return versionFormats(version)
    .map((value) => {
      const option = (form.MediaType === 6 ? bookFormats : mediaFormats).find(
        (option) => option.value === value,
      )
      return option ? optionLabel(option) : '—'
    })
    .join(' / ')
}
function chooseVersion() {
  dismissMessage(error.value)
  error.value = ''
  if (addingVersion.value) {
    selectedPlatform.value = ''
    selectedStore.value = ''
    isPhysical.value = false
    form.MediaFormat =
      (form.MediaType === 6 ? bookFormats : mediaFormats).find(
        (option) =>
          !versions.value.some((version) => versionFormats(version).includes(option.value)),
      )?.value ?? 1
    form.Info = ''
    isCompleteBox.value = false
    ownedSeasons.value = []
    ownershipVersion.value++
    return
  }
  const version = versions.value.find((version) => version.id === selectedVersion.value)
  if (!version) return
  selectedPlatform.value = version.platform ?? ''
  isPhysical.value = version.isPhysical ?? false
  selectedStore.value = version.isPhysical ? '' : (version.store ?? '')
  form.MediaFormat = version.mediaFormat ?? 1
  form.Info = version.info ?? ''
  isCompleteBox.value = version.isCompleteBox ?? false
  ownedSeasons.value = version.ownedSeasons?.map((season) => ({ ...season })) ?? []
  ownershipVersion.value++
}
function startAddingVersion() {
  selectedVersion.value = -1
  chooseVersion()
}
const selectedPlatform = ref<number | ''>('')
const selectedStore = ref<number | ''>('')
const availableStores = computed(() => gameStoreOptions(selectedPlatform.value))
watch(availableStores, (stores) => {
  if (selectedStore.value !== '' && !stores.some((store) => store.value === selectedStore.value))
    selectedStore.value = ''
})
const isPhysical = ref(false)
watch(isPhysical, (physical) => {
  if (physical) selectedStore.value = ''
})
const initialName = ref('')
const isCompleteBox = ref(false)
const isCollection = ref(false)
const collectionContents = ref<CollectionContent[]>([])
const inspectedTmdbId = ref<number | null>(null)
const inspectedContent = computed(
  () =>
    collectionContents.value.find((entry) => entry.tmdbId === inspectedTmdbId.value) ??
    collectionContents.value[0],
)
watch(isCollection, (value) => {
  if (value && !collectionContents.value.length) collectionContents.value = [{ name: '' }]
})
watch(
  () => form.MediaType,
  (value, previous) => {
    if (value !== previous && !props.item) {
      isCollection.value = false
      collectionContents.value = []
    }
  },
)
const ownedSeasons = ref<OwnedSeason[]>([])
const ownershipVersion = ref(0)
const selectedBoardFormat = ref<number | ''>('')
const selectedBoardKind = ref(1)
const baseGames = ref<BoardGameReference[]>([])
const isTabletopGame = computed(() => form.MediaType === 4)
const isVideoGame = computed(() => form.MediaType === 3)
const availablePlatforms = computed(() =>
  igdbPlatformOptions(
    props.item?.sourceMetadata?.source === 'IGDB' ? props.item.sourceMetadata.platforms : null,
  ),
)
const savedPlatform = computed(() =>
  gamePlatforms.find(
    (platform) =>
      platform.value === selectedPlatform.value &&
      !availablePlatforms.value.some((option) => option.value === platform.value),
  ),
)
const isPcGame = computed(() => isVideoGame.value && selectedPlatform.value === pcPlatform)
const hasMediaFormat = computed(
  () =>
    form.MediaType === 1 || form.MediaType === 2 || form.MediaType === 5 || form.MediaType === 6,
)
const formCategory = computed(
  () => mediaTypes.find((type) => type.value === form.MediaType)?.id ?? 'all',
)
const open = ref(false)
const transferWishId = ref<number | null>(null)
const saving = ref(false)
const error = ref('')
const errorParams = ref<Record<string, string>>({})
const { show, dismissMessage } = useSnackbar()
const pendingSave = ref(false)
let savedName = ''
let versionAdded = false
let savedMediaType = 1
let savedId: number | undefined
const transitioning = ref(false)
const dialogContent = ref<{ $el: HTMLElement } | null>(null)
const { reset: resetHeight } = useAnimatedHeight(
  () => dialogContent.value?.$el ?? null,
  () => open.value && !transitioning.value,
)
const trigger = ref<{ $el: HTMLButtonElement } | null>(null)
const returnFocusTarget = ref<HTMLElement | null>(null)
const posterFailed = ref(false)
const previewItem = computed(() => {
  if (catalogPreview.value) return catalogPreview.value
  if (!props.item || !isCollection.value) return props.item
  const cover = inspectedContent.value
  return { ...props.item, tmdbId: cover?.tmdbId ?? null, posterPath: cover?.posterPath ?? null }
})
const editPosterUrl = computed(() => (previewItem.value ? itemCoverUrl(previewItem.value) : null))
const editSourceUrl = computed(() =>
  previewItem.value ? itemSourceUrl(previewItem.value) : undefined,
)
const editMetadata = computed(() =>
  catalogPreview.value
    ? catalogPreview.value.sourceMetadata
    : isCollection.value
      ? (inspectedContent.value?.sourceMetadata ??
        (inspectedContent.value?.tmdbId === props.item?.tmdbId ? props.item?.sourceMetadata : null))
      : props.item?.sourceMetadata,
)
watch(editPosterUrl, () => {
  posterFailed.value = false
})

function finishClose() {
  resetHeight()
  transitioning.value = false
  nextTick(() => {
    const target = [
      returnFocusTarget.value,
      trigger.value?.$el,
      document.querySelector<HTMLElement>('.brand'),
    ].find((element) => element?.isConnected)
    target?.focus({ preventScroll: true })
  })
  if (!pendingSave.value) {
    emit('closed')
    return
  }
  pendingSave.value = false
  Object.assign(form, { MediaType: 1, Name: '', MediaFormat: 1, Info: '' })
  show(
    versionAdded
      ? 'itemForm.versionAdded'
      : itemNoticeKey(props.item ? 'updated' : 'saved', savedMediaType),
    'success',
    {
      name: savedName,
    },
    savedId,
  )
  emit('closed')
}

function optionLabel(option: { value: number; label: string }) {
  if (form.MediaType === 6) return t(option.label)
  return form.MediaType === 5 && option.value !== otherOption
    ? t(`music.formats.${option.value}`)
    : option.value === otherOption
      ? t('common.other')
      : option.label
}

function addTmdbMember(member: TmdbResult) {
  if (
    collectionContents.value.length >= 100 ||
    collectionContents.value.some((entry) => entry.tmdbId === member.tmdbId)
  )
    return
  collectionContents.value = [
    ...collectionContents.value,
    {
      name: member.title,
      tmdbId: member.tmdbId,
      posterPath: member.posterPath,
      sourceMetadata: {
        classifications: member.classifications,
        localizedClassifications: member.localizedClassifications,
        ratings: member.ratings,
        source: 'TMDB',
        title: member.title,
        originalTitle: member.originalTitle,
        overview: member.overview,
        releaseDate: member.releaseDate,
        language: member.language,
        platforms: [],
        fetchedAt: null,
        numberOfSeasons: member.numberOfSeasons,
        numberOfEpisodes: member.numberOfEpisodes,
        seasons: member.seasons,
      },
    },
  ]
  inspectedTmdbId.value = member.tmdbId
}

function prepareForm() {
  transferWishId.value = null
  const defaults = readCollectionDefaults()
  userRating.value = props.item?.userRating ?? null
  manualGroups.value = props.item?.manualGroups?.map((group) => ({ ...group })) ?? []
  catalogPreview.value = null
  tvFranchise.value = props.item?.tvFranchise ? { id: props.item.tvFranchise.id } : {}
  if (!open.value) resetHeight()
  selectedVersion.value = 0
  inspectedTmdbId.value =
    props.item?.tmdbId !== props.item?.collectionContents?.[0]?.tmdbId
      ? (props.item?.tmdbId ?? null)
      : null
  isCollection.value = props.item?.isCollection ?? false
  collectionContents.value = props.item?.collectionContents?.map((entry) => ({ ...entry })) ?? []
  selectedBoardKind.value = props.item ? (boardGameKind(props.item) ?? 99) : 1
  baseGames.value = props.item
    ? boardGameParents(props.item).map((game) => {
        const owned = props.items.find(
          (item) =>
            item.mediaType === 4 &&
            item.id !== props.item?.id &&
            (game.collectionItemId
              ? item.id === game.collectionItemId
              : game.bggId && item.bggId === game.bggId),
        )
        return owned
          ? { collectionItemId: owned.id, name: owned.name, bggId: owned.bggId }
          : { ...game }
      })
    : []
  ownershipVersion.value++
  isCompleteBox.value = props.item?.isCompleteBox ?? false
  ownedSeasons.value = props.item?.ownedSeasons?.map((season) => ({ ...season })) ?? []
  posterFailed.value = false
  returnFocusTarget.value = null
  dismissMessage(error.value)
  error.value = ''
  selectedPlatform.value = props.item ? (props.item.platform ?? '') : defaults.gamePlatform
  selectedStore.value = props.item?.isPhysical ? '' : (props.item?.store ?? '')
  isPhysical.value = props.item ? (props.item.isPhysical ?? false) : defaults.isPhysical
  selectedBoardFormat.value =
    props.item?.mediaType === 4 &&
    boardGameFormats.some((format) => format.value === props.item?.mediaFormat)
      ? props.item.mediaFormat!
      : props.item
        ? ''
        : defaults.boardGameFormat
  if (props.item) {
    Object.assign(form, {
      Name:
        props.item.mediaType === 5 ? props.item.name : displayItemName(props.item, locale.value),
      MediaType: props.item.mediaType,
      MediaFormat: props.item.mediaFormat ?? '',
      Info: props.item.info ?? '',
    })
  } else {
    form.MediaType = mediaTypes.find((type) => type.id === props.category)?.value ?? 1
    form.MediaFormat =
      form.MediaType === 6
        ? (defaults.bookFormat ?? 11)
        : form.MediaType === 5
          ? (defaults.musicFormat ?? 7)
          : defaults.mediaFormat
  }
  music.value = props.item?.music
    ? structuredClone(JSON.parse(JSON.stringify(props.item.music)))
    : emptyMusic()
  book.value = props.item?.book
    ? structuredClone(JSON.parse(JSON.stringify(props.item.book)))
    : emptyBook()
  initialName.value = form.Name
}

function selectRelated(id: number) {
  if (saving.value || versionDialogOpen.value) return
  catalogPreview.value = null
  if (id === props.item?.id) return
  emit('select-related', id)
}
watch(
  () => props.item,
  (item, previous) => {
    if (props.group && open.value && item !== previous) {
      const target = returnFocusTarget.value
      prepareForm()
      returnFocusTarget.value = target
    }
  },
)

async function save() {
  if (saving.value || catalogPreview.value || props.group) return
  if (!addingVersion.value && manualFranchiseField.value?.commit() === false) {
    reportError(manualGroupTextKey(form.MediaType, 'nameRequired'))
    return
  }
  dismissMessage(error.value)
  error.value = ''
  if (
    form.MediaType === 2 &&
    !addingVersion.value &&
    tvFranchise.value.name !== undefined &&
    !tvFranchise.value.name.trim()
  ) {
    reportError('tvFranchises.nameRequired')
    return
  }
  if (!addingVersion.value && !form.Name.trim()) {
    reportError('itemForm.nameRequired')
    return
  }
  if (isVideoGame.value && selectedPlatform.value === '') {
    reportError('itemForm.platformRequired')
    return
  }
  if (isPcGame.value && !isPhysical.value && selectedStore.value === '') {
    reportError('itemForm.storeRequired')
    return
  }
  if (isTabletopGame.value && selectedBoardFormat.value === '') {
    reportError('itemForm.gameTypeRequired')
    return
  }
  if (
    !addingVersion.value &&
    hasMediaFormat.value &&
    isCollection.value &&
    (!collectionContents.value.length ||
      collectionContents.value.some((entry) => !entry.name.trim()))
  ) {
    reportError('mediaCollection.contentsRequired')
    return
  }
  saving.value = true
  const requestedName =
    addingVersion.value && props.item ? displayItemName(props.item, locale.value) : form.Name.trim()
  const requestedMediaType = form.MediaType
  try {
    const response = await apiRequest(
      props.item
        ? `/api/collection/${props.item.id}${addingVersion.value ? '/versions' : ''}`
        : '/api/collection',
      {
        method: props.item && !addingVersion.value ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          ...(transferWishId.value ? { WishlistId: transferWishId.value } : {}),
          ...(!addingVersion.value && (userRating.value !== null || props.item?.userRating != null)
            ? { UserRating: userRating.value, ClearUserRating: userRating.value === null }
            : {}),
          ...(props.item && selectedVersion.value > 0 ? { VersionId: selectedVersion.value } : {}),
          Name: requestedName,
          ...(form.MediaType === 6
            ? {
                Book: {
                  ...book.value,
                  title: requestedName,
                  pageCount:
                    book.value.pageCount === null || String(book.value.pageCount) === ''
                      ? null
                      : Number(book.value.pageCount),
                },
              }
            : {}),
          ...(form.MediaType === 5 ? { Music: { ...music.value, title: requestedName } } : {}),
          ...(form.MediaType === 2 &&
          !addingVersion.value &&
          (Object.keys(tvFranchise.value).length || props.item?.tvFranchise)
            ? { TvFranchise: tvFranchise.value }
            : {}),
          ...(!addingVersion.value &&
          [1, 3, 6].includes(form.MediaType) &&
          (manualGroups.value.length || props.item?.manualGroups?.length)
            ? { ManualGroups: manualGroups.value }
            : {}),
          MediaFormat: isTabletopGame.value
            ? selectedBoardFormat.value
            : hasMediaFormat.value
              ? form.MediaFormat
              : null,
          ...(isVideoGame.value ? { Platform: selectedPlatform.value } : {}),
          ...(isVideoGame.value && !isPhysical.value && selectedStore.value !== ''
            ? { Store: selectedStore.value }
            : {}),
          ...(isVideoGame.value ? { IsPhysical: isPhysical.value } : {}),
          ...(!addingVersion.value &&
          hasMediaFormat.value &&
          (isCollection.value || props.item?.isCollection)
            ? {
                IsCollection: isCollection.value,
                ...(collectionContents.value.some((entry) => entry.tmdbId)
                  ? { TmdbLanguage: locale.value === 'fi' ? 'fi-FI' : 'en-US' }
                  : {}),
                ...(isCollection.value && inspectedContent.value?.tmdbId
                  ? { CoverTmdbId: inspectedContent.value.tmdbId }
                  : {}),
                CollectionContents: isCollection.value
                  ? collectionContents.value.map((entry) => ({
                      Name: entry.name.trim(),
                      ...(entry.tmdbId ? { TmdbId: entry.tmdbId } : {}),
                    }))
                  : [],
              }
            : {}),
          ...(isTabletopGame.value
            ? {
                BoardGameKind: selectedBoardKind.value,
                BaseGames:
                  selectedBoardKind.value === 2 || selectedBoardKind.value === 99
                    ? baseGames.value.filter((game) => game.collectionItemId || game.name.trim())
                    : [],
              }
            : {}),
          ...(props.item?.tmdbId && !addingVersion.value
            ? { NameWasEdited: form.Name.trim() !== initialName.value.trim() }
            : {}),
          ...(form.MediaType === 2 && !isCollection.value
            ? { IsCompleteBox: isCompleteBox.value, OwnedSeasons: ownedSeasons.value }
            : {}),
        }),
      },
    )
    if (!response.ok) {
      if (response.status === 409) {
        const problem = await response.json().catch(() => ({}))
        if (problem.code === 'loan_active') {
          reportError('loans.activeError')
          return
        }
        if (problem.code === 'collection_duplicate') {
          reportError('itemForm.duplicate', {
            name: typeof problem.name === 'string' ? problem.name : requestedName,
          })
          return
        }
      }
      reportError(
        response.status === 400
          ? 'itemForm.validationError'
          : response.status === 404
            ? 'itemForm.notFound'
            : 'itemForm.saveError',
      )
      return
    }
    const saved = await response.json().catch(() => null)
    savedId =
      props.item?.id ?? (Number.isSafeInteger(saved?.id) && saved.id > 0 ? saved.id : undefined)
    versionAdded = saved?.versionAdded === true
    savedName = versionAdded && saved?.name ? displayItemName(saved, locale.value) : requestedName
    savedMediaType = requestedMediaType
    pendingSave.value = true
    open.value = false
    emit('saved')
  } catch {
    reportError('itemForm.saveError')
  } finally {
    saving.value = false
  }
}

function openEditor(target: HTMLElement, versionId = 0) {
  if (!props.item || open.value || pendingSave.value || transitioning.value) return
  prepareForm()
  if (versionId !== 0 && versions.value.some((version) => version.id === versionId)) {
    selectedVersion.value = versionId
    chooseVersion()
  }
  returnFocusTarget.value = target
  open.value = true
}

function openWish(entry: WishlistEntry, target?: HTMLElement) {
  if (open.value || saving.value) return
  prepareForm()
  returnFocusTarget.value = target ?? null
  form.Name = entry.name
  form.MediaType = entry.mediaType
  form.MediaFormat = entry.mediaFormat ?? 1
  form.Info = entry.info ?? ''
  selectedPlatform.value = entry.platform ?? ''
  selectedBoardFormat.value = entry.mediaFormat ?? ''
  isCollection.value = false
  transferWishId.value = entry.id
  open.value = true
}
defineExpose({ openEditor, openWish })

function reportError(message: string, params: Record<string, string> = {}) {
  error.value = message
  errorParams.value = params
  show(message, 'error', params)
}
</script>

<template>
  <Dialog.Root
    v-model:open="open"
    :persistent-elements="snackbarElements()"
    :close-on-escape="!saving && !versionDialogOpen && !linkingGroup"
    :close-on-interact-outside="!saving && !versionDialogOpen && !linkingGroup"
    lazy-mount
  >
    <ToolbarTooltip
      v-if="item && !hideTrigger"
      v-slot="{ describedby }"
      :text="t('collection.edit')"
      class="collection-action-tooltip"
    >
      <Dialog.Trigger
        ref="trigger"
        :disabled="pendingSave || transitioning"
        class="collection-edit-button collection-icon-button"
        :aria-label="t('collection.editItem', { name: displayItemName(item, locale) })"
        :aria-describedby="describedby"
        @click="prepareForm"
      >
        <ToolbarIcon name="wrench" />
      </Dialog.Trigger>
    </ToolbarTooltip>
    <ToolbarTooltip
      v-else-if="!item && !hideTrigger"
      v-slot="{ describedby }"
      :text="t('collection.manualAddTooltip')"
      class="collection-action-tooltip collection-add-tooltip"
    >
      <Dialog.Trigger
        ref="trigger"
        :disabled="pendingSave || transitioning"
        class="collection-add-button positive-button"
        :aria-describedby="describedby"
        @click="prepareForm"
      >
        <ToolbarIcon name="plus" />
        <span>{{ t(`collection.manualAdd.${category}`) }}</span>
      </Dialog.Trigger>
    </ToolbarTooltip>
    <Teleport to="body">
      <Transition
        name="item-modal"
        @before-enter="transitioning = true"
        @after-enter="transitioning = false"
        @enter-cancelled="transitioning = false"
        @before-leave="transitioning = true"
        @after-leave="finishClose"
        @leave-cancelled="transitioning = false"
      >
        <div
          v-if="!nested || open"
          v-show="open"
          class="item-dialog-layer"
          :inert="!open"
          :aria-hidden="!open"
        >
          <Dialog.Backdrop class="item-dialog-backdrop" :hidden="false" />
          <Dialog.Positioner class="item-dialog-positioner">
            <Dialog.Content
              ref="dialogContent"
              class="item-dialog"
              :class="{
                'item-dialog-add': !item,
                'item-dialog-edit': !!item,
                'item-dialog-with-details':
                  !!item?.sourceMetadata || !!item?.book || !!item?.music || !!catalogPreview,
                'catalog-group-dialog': !!group,
              }"
              :hidden="false"
            >
              <Dialog.Title class="item-dialog-title">{{
                group
                  ? t(
                      item?.mediaType === 6
                        ? 'catalogGroups.bookTitle'
                        : group.source === 'TMDB'
                          ? 'catalogGroups.movieTitle'
                          : group.source === 'IGDB'
                            ? 'catalogGroups.gameTitle'
                            : 'catalogGroups.title',
                      { name: group.name },
                    )
                  : t(
                      item
                        ? `collection.editTitles.${formCategory}`
                        : `collection.add.${formCategory}`,
                    )
              }}</Dialog.Title>
              <Dialog.Description class="item-dialog-description">
                {{
                  t(
                    group
                      ? item?.mediaType === 6
                        ? 'catalogGroups.bookDescription'
                        : group.source === 'TMDB'
                          ? 'catalogGroups.movieDescription'
                          : group.source === 'IGDB'
                            ? 'catalogGroups.gameDescription'
                            : 'catalogGroups.description'
                      : item
                        ? 'itemForm.editDescription'
                        : 'itemForm.description',
                  )
                }}
              </Dialog.Description>
              <div
                class="item-dialog-body"
                :class="{
                  'item-dialog-body-with-details':
                    !!item?.sourceMetadata || !!item?.book || !!item?.music || !!catalogPreview,
                }"
              >
                <div
                  v-if="editPosterUrl || editMetadata || item?.book || item?.music"
                  class="item-dialog-source"
                  :class="{ 'item-dialog-source-with-poster': editPosterUrl && !posterFailed }"
                >
                  <CoverPreview
                    v-if="editPosterUrl && !posterFailed"
                    :src="editPosterUrl"
                    :name="previewItem ? displayItemName(previewItem, locale) : ''"
                  >
                    <ToolbarTooltip
                      v-slot="{ describedby }"
                      :text="previewItem ? t(itemSourceTooltip(previewItem)) : ''"
                      :disabled="!editSourceUrl"
                      class="cover-tooltip item-dialog-cover-tooltip"
                    >
                      <component
                        :is="editSourceUrl ? 'a' : 'span'"
                        :aria-describedby="describedby"
                        :href="editSourceUrl"
                        :target="editSourceUrl ? '_blank' : undefined"
                        :rel="editSourceUrl ? 'noopener noreferrer' : undefined"
                        :aria-label="
                          previewItem && editSourceUrl
                            ? t('sourceMetadata.openSource', {
                                name: displayItemName(previewItem, locale),
                                source: itemSourceName(previewItem),
                              })
                            : undefined
                        "
                        class="item-dialog-cover-link"
                      >
                        <FadingCover
                          mode="out-in"
                          image-class="item-dialog-poster"
                          :src="editPosterUrl"
                          :alt="previewItem ? displayItemName(previewItem, locale) : ''"
                          :width="120"
                          :height="180"
                          @error="
                            (source) => {
                              if (source === editPosterUrl) posterFailed = true
                            }
                          "
                        />
                      </component>
                    </ToolbarTooltip>
                  </CoverPreview>
                  <Transition name="details-fade" mode="out-in">
                    <BookDetails v-if="item?.book" :book="item.book" />
                    <MusicDetails
                      v-else-if="item?.music && form.MediaType === 5"
                      :music="item.music"
                    />
                    <CollectionSourceDetails
                      v-else-if="editMetadata"
                      :key="
                        catalogPreview
                          ? `preview:${catalogPreview.mediaType}:${catalogPreview.tmdbId ?? catalogPreview.igdbId}`
                          : `${item?.id ?? 'new'}:${isCollection ? (inspectedContent?.tmdbId ?? 'single') : 'single'}`
                      "
                      :metadata="editMetadata"
                      :media-type="catalogPreview?.mediaType ?? form.MediaType"
                    />
                  </Transition>
                </div>
                <form
                  class="item-form"
                  autocomplete="off"
                  :aria-busy="saving"
                  @submit.prevent="save"
                >
                  <fieldset
                    class="item-form-fields"
                    :disabled="saving || versionDialogOpen || linkingGroup"
                  >
                    <template v-if="group">
                      <strong>{{
                        t('catalogGroups.members', { count: relatedItems.length })
                      }}</strong>
                      <small v-if="relatedItems.length > 1">{{
                        t('catalogGroups.reorderHint')
                      }}</small>
                      <nav
                        ref="relatedList"
                        class="catalog-group-members"
                        :aria-label="t('catalogGroups.selectTitle')"
                      >
                        <TransitionGroup
                          name="collection-content"
                          tag="div"
                          class="catalog-group-member-items"
                        >
                          <div
                            v-for="(entry, index) in orderedRelatedItems"
                            :key="entry.id"
                            class="catalog-group-member"
                            :data-collection-index="index"
                            :class="{
                              'collection-entry-dragging': relatedDraggedIndex === index,
                              'collection-entry-drop-target':
                                relatedDropIndex === index && relatedDraggedIndex !== index,
                            }"
                            @dragover="overRelatedDrag(index, $event)"
                            @drop="dropRelated(index, $event)"
                          >
                            <CollectionDragHandle
                              :index="index"
                              :count="orderedRelatedItems.length"
                              @click="selectRelated(entry.id)"
                              @start="startRelatedDrag(index, $event)"
                              @end="endRelatedDrag"
                              @move="moveRelated(index, $event)"
                            />
                            <button
                              type="button"
                              class="catalog-group-member-name"
                              :aria-pressed="!catalogPreview && entry.id === item?.id"
                              :data-related-id="entry.id"
                              @click="selectRelated(entry.id)"
                            >
                              {{ displayItemName(entry, locale) }}
                              <small
                                v-if="entry.mediaType === 6 && entry.book?.seriesNumber != null"
                              >
                                · {{ t('books.seriesPart', { number: entry.book.seriesNumber }) }}
                              </small>
                            </button>
                          </div>
                        </TransitionGroup>
                      </nav>
                      <TmdbCollectionMovies
                        v-if="open && group.source === 'TMDB' && !demoEnabled"
                        :group-id="group.id"
                        :items="items"
                        :previewed-id="catalogPreview?.tmdbId ?? null"
                        @preview="previewCatalog"
                        @select-owned="selectRelated"
                        @saved="catalogImported"
                      />
                      <IgdbFranchiseGames
                        v-if="open && group.source === 'IGDB' && !demoEnabled"
                        :group-id="group.id"
                        :items="items"
                        :previewed-id="catalogPreview?.igdbId ?? null"
                        @preview="previewCatalog"
                        @select-owned="selectRelated"
                        @saved="catalogImported"
                      />
                      <p v-if="demoEnabled && ['TMDB', 'IGDB'].includes(group.source)">
                        {{ t('demo.searchUnavailable') }}
                      </p>
                      <LinkFranchiseItem
                        v-if="item && [1, 3, 6].includes(item.mediaType)"
                        :group="group"
                        :media-type="item.mediaType"
                        :items="items"
                        @saved="emit('saved')"
                        @busy="linkingGroup = $event"
                      />
                    </template>
                    <p v-if="catalogPreview" class="catalog-group-preview-notice" role="status">
                      {{ t('catalogGroups.previewNotice') }}
                      <button type="button" @click="catalogPreview = null">
                        {{ t('catalogGroups.backToEditing') }}
                      </button>
                    </p>
                    <div v-if="!group" class="catalog-group-owned-fields">
                      <dl v-if="item" class="item-form-category">
                        <dt>{{ t('itemForm.category') }}</dt>
                        <dd>{{ t(`sidebar.${formCategory}`) }}</dd>
                      </dl>
                      <label v-else-if="category === 'all'" class="item-form-field">
                        <span>{{ t('itemForm.category') }}</span>
                        <SelectControl>
                          <select v-model.number="form.MediaType" name="MediaType">
                            <option
                              v-for="type in mediaTypes"
                              :key="type.value"
                              :value="type.value"
                            >
                              {{ t(type.label) }}
                            </option>
                          </select>
                        </SelectControl>
                      </label>
                      <div
                        v-if="item && (versions.length > 1 || addingVersion)"
                        class="collection-version-control"
                      >
                        <label class="item-form-field">
                          <span>{{ t('itemForm.version') }}</span>
                          <SelectControl>
                            <select
                              v-model.number="selectedVersion"
                              name="VersionId"
                              @change="chooseVersion"
                            >
                              <option
                                v-for="version in versions"
                                :key="version.id"
                                :value="version.id"
                              >
                                {{ versionLabel(version) }}
                              </option>
                              <option v-if="canAddVersion" :value="-1">
                                {{ t(isVideoGame ? 'itemForm.addPlatform' : 'itemForm.addFormat') }}
                              </option>
                            </select>
                          </SelectControl>
                        </label>
                        <DeleteCollectionVersionDialog
                          v-if="selectedOwnedVersion"
                          :item="item"
                          :version="selectedOwnedVersion"
                          :label="versionLabel(selectedOwnedVersion)"
                          @busy="versionDialogOpen = $event"
                          @deleted="versionDeleted"
                        />
                      </div>
                      <button
                        v-if="canAddVersion && !addingVersion"
                        class="positive-button collection-version-add"
                        type="button"
                        @click="startAddingVersion"
                      >
                        <ToolbarIcon name="plus" />
                        {{ t(isVideoGame ? 'itemForm.addPlatform' : 'itemForm.addFormat') }}
                      </button>
                      <p v-if="addingVersion" class="collection-version-hint">
                        {{ t('itemForm.addVersionHint') }}
                      </p>
                      <label
                        v-if="
                          !transferWishId &&
                          !addingVersion &&
                          (form.MediaType === 1 || item?.isCollection)
                        "
                        class="item-form-checkbox"
                      >
                        <input v-model="isCollection" name="IsCollection" type="checkbox" />
                        <span>{{ t('mediaCollection.label') }}</span>
                      </label>
                      <p v-if="addingVersion && item">{{ displayItemName(item, locale) }}</p>
                      <label v-else class="item-form-field">
                        <span>{{ t('itemForm.name') }}</span>
                        <input
                          v-model="form.Name"
                          name="Name"
                          type="text"
                          required
                          maxlength="300"
                        />
                      </label>
                      <BookFields
                        v-if="form.MediaType === 6 && !item?.book?.googlebooksId"
                        v-model="book"
                      />
                      <MusicFields
                        v-if="form.MediaType === 5 && !item?.music?.discogsId"
                        v-model="music"
                      />
                      <TvFranchiseField
                        v-if="form.MediaType === 2 && !addingVersion"
                        v-model="tvFranchise"
                        :current="item?.tvFranchise"
                        :session-key="`${open}:${item?.id ?? 'new'}`"
                      />
                      <ManualFranchiseField
                        v-if="[1, 3, 6].includes(form.MediaType) && !addingVersion"
                        ref="manualFranchiseField"
                        v-model="manualGroups"
                        :media-type="form.MediaType"
                        :current="item?.manualGroups"
                        :provider-groups="item?.sourceMetadata?.groups"
                        :session-key="`${open}:${item?.id ?? 'new'}`"
                      />
                      <BookSeriesNumberField
                        v-if="form.MediaType === 6 && !addingVersion"
                        v-model="book.seriesNumber"
                      />
                      <MediaCollectionContents
                        v-if="hasMediaFormat && isCollection && !addingVersion"
                        v-model="collectionContents"
                        :inspected-tmdb-id="inspectedContent?.tmdbId"
                        @inspect="inspectedTmdbId = $event.tmdbId ?? null"
                      >
                        <template v-if="item" #add>
                          <CatalogImportDialog
                            :category="form.MediaType === 2 ? 'tvSeries' : 'movies'"
                            member-picker
                            :disabled="collectionContents.length >= 100"
                            :existing-tmdb-ids="
                              collectionContents.flatMap((entry) =>
                                entry.tmdbId ? [entry.tmdbId] : [],
                              )
                            "
                            @member-selected="addTmdbMember"
                          />
                        </template>
                      </MediaCollectionContents>
                      <BoardGameFields
                        v-if="isTabletopGame"
                        v-model:kind="selectedBoardKind"
                        v-model:base-games="baseGames"
                        :items="items"
                        :item-id="item?.id"
                      />

                      <label v-if="isVideoGame" class="item-form-field">
                        <span>{{ t('itemForm.platform') }}</span>
                        <SelectControl>
                          <select v-model.number="selectedPlatform" name="Platform" required>
                            <option value="" disabled>{{ t('itemForm.choosePlatform') }}</option>
                            <option v-if="savedPlatform" :value="savedPlatform.value" disabled>
                              {{
                                t('itemForm.currentPlatform', {
                                  platform: optionLabel(savedPlatform),
                                })
                              }}
                            </option>
                            <option
                              v-for="platform in availablePlatforms"
                              :key="platform.value"
                              :value="platform.value"
                            >
                              {{ optionLabel(platform) }}
                            </option>
                          </select>
                        </SelectControl>
                      </label>
                      <label v-else-if="isTabletopGame" class="item-form-field">
                        <span>{{ t('itemForm.gameType') }}</span>
                        <SelectControl>
                          <select v-model.number="selectedBoardFormat" name="MediaFormat" required>
                            <option value="" disabled>{{ t('itemForm.chooseGameType') }}</option>
                            <option
                              v-for="format in boardGameFormats"
                              :key="format.value"
                              :value="format.value"
                            >
                              {{ t(format.label) }}
                            </option>
                          </select>
                        </SelectControl>
                      </label>
                      <label v-else-if="hasMediaFormat" class="item-form-field">
                        <span>{{
                          t(
                            form.MediaType === 2 && !isCollection
                              ? 'tvOwnership.defaultFormat'
                              : 'itemForm.mediaFormat',
                          )
                        }}</span>
                        <SelectControl>
                          <select v-model.number="form.MediaFormat" name="MediaFormat" required>
                            <option v-if="item?.mediaFormat === null" value="" disabled>
                              {{ t('itemForm.chooseFormat') }}
                            </option>
                            <option
                              v-for="format in form.MediaType === 6
                                ? bookFormats
                                : form.MediaType === 5
                                  ? musicFormats
                                  : mediaFormats"
                              :key="format.value"
                              :value="format.value"
                            >
                              {{ optionLabel(format) }}
                            </option>
                          </select>
                        </SelectControl>
                      </label>
                      <TvSeasonOwnership
                        v-if="form.MediaType === 2 && !isCollection"
                        :key="ownershipVersion"
                        v-model:complete-box="isCompleteBox"
                        v-model:owned-seasons="ownedSeasons"
                        :default-format="Number(form.MediaFormat) || 1"
                        :season-count="item?.sourceMetadata?.numberOfSeasons"
                        :episode-count="item?.sourceMetadata?.numberOfEpisodes"
                        :seasons="item?.sourceMetadata?.seasons"
                      />
                      <label v-if="isVideoGame" class="item-form-field">
                        <span>{{ t('itemForm.store') }}</span>
                        <SelectControl>
                          <select
                            v-model.number="selectedStore"
                            name="Store"
                            :disabled="isPhysical || selectedPlatform === ''"
                            :required="isPcGame && !isPhysical"
                          >
                            <option value="">
                              {{
                                t(
                                  isPcGame && !isPhysical
                                    ? 'itemForm.chooseStore'
                                    : 'itemForm.chooseStoreOptional',
                                )
                              }}
                            </option>
                            <option
                              v-for="store in availableStores"
                              :key="store.value"
                              :value="store.value"
                            >
                              {{ optionLabel(store) }}
                            </option>
                          </select>
                        </SelectControl>
                      </label>
                      <label v-if="isVideoGame" class="item-form-checkbox">
                        <input v-model="isPhysical" type="checkbox" name="IsPhysical" />
                        <span>{{ t('itemForm.isPhysical') }}</span>
                      </label>
                      <StarRating v-if="!addingVersion" v-model="userRating" editable />
                      <label class="item-form-field">
                        <span>{{ t('itemForm.info') }}</span>
                        <textarea
                          v-model="form.Info"
                          name="Info"
                          rows="4"
                          maxlength="10000"
                        ></textarea>
                      </label>
                    </div>
                  </fieldset>
                  <p v-if="error && !group" class="item-form-error" role="alert">
                    {{ t(error, errorParams) }}
                  </p>
                  <div class="item-dialog-actions">
                    <Dialog.CloseTrigger
                      class="item-dialog-cancel"
                      type="button"
                      :disabled="saving || versionDialogOpen || linkingGroup"
                      >{{
                        t(group ? 'catalogGroups.close' : 'itemForm.close')
                      }}</Dialog.CloseTrigger
                    >
                    <button
                      v-if="group && item && !catalogPreview"
                      type="button"
                      class="positive-button catalog-group-edit-button"
                      @click="emit('edit-item', item.id, $event.currentTarget as HTMLElement)"
                    >
                      {{ t('catalogGroups.edit') }}
                    </button>
                    <button
                      v-if="!group"
                      class="item-dialog-primary"
                      type="submit"
                      :disabled="saving || versionDialogOpen"
                    >
                      {{
                        t(
                          saving
                            ? 'itemForm.saving'
                            : item && !addingVersion
                              ? 'itemForm.saveChanges'
                              : 'itemForm.add',
                        )
                      }}
                    </button>
                  </div>
                </form>
              </div>
            </Dialog.Content>
          </Dialog.Positioner>
        </div>
      </Transition>
    </Teleport>
  </Dialog.Root>
</template>

<style src="../style/collection-item-dialog.css"></style>
<style src="../style/collection-version-control.css"></style>
