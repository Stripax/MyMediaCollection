<script setup lang="ts">
import SelectControl from './SelectControl.vue'
import { useI18n } from 'vue-i18n'
import { ref, useId } from 'vue'
import type { CollectionFilters } from '../composables/useCollectionFilters'
import type { ClassificationOption, ClassificationKind } from '../models/classifications'
import ToolbarTooltip from './ToolbarTooltip.vue'
import { catalogGroupKey, manualGroupTextKey, type CatalogGroup } from '../models/catalogGroups'
import {
  mediaCategories,
  mediaFormats,
  musicFormats,
  bookFormats,
  gamePlatforms,
  gameStores,
  boardGameFormats,
  otherOption,
} from '../models/collection'
import '../style/collection-filters.css'

const filters = defineModel<CollectionFilters>({ required: true })
withDefaults(
  defineProps<{
    allCategories: boolean
    mediaType: number | ''
    active: boolean
    groups?: CatalogGroup[]
    baseGames?: ClassificationOption[]
    artists?: ClassificationOption[]
    classifications?: Record<ClassificationKind, ClassificationOption[]>
  }>(),
  {
    groups: () => [],
    baseGames: () => [],
    artists: () => [],
    classifications: () => ({ genres: [], topics: [], mechanics: [] }),
  },
)
const emit = defineEmits<{ reset: [] }>()
const { t, locale } = useI18n({ useScope: 'global' })
const ratingThresholds = Array.from({ length: 9 }, (_, index) => 1 + index / 2)
function ratingLabel(rating: number) {
  return t('ratings.minimum', {
    rating: new Intl.NumberFormat(locale.value, { maximumFractionDigits: 1 }).format(rating),
  })
}
const expanded = ref(false)
const panelId = useId()
function optionLabel(option: { value: number; label: string }) {
  if (option.label.startsWith('books.')) return t(option.label)
  return musicFormats.some(
    (entry) =>
      entry.value === option.value && entry.label === option.label && entry.value !== otherOption,
  )
    ? t(`music.formats.${option.value}`)
    : option.value === otherOption
      ? t('common.other')
      : option.label
}
function showPanel(element: Element) {
  element.removeAttribute('inert')
  element.removeAttribute('aria-hidden')
}
function hidePanel(element: Element) {
  element.setAttribute('inert', '')
  element.setAttribute('aria-hidden', 'true')
}
</script>

<template>
  <section class="collection-filters">
    <div class="collection-filter-bar">
      <slot name="search" />
      <h3 class="collection-filters-heading">
        <ToolbarTooltip
          v-slot="{ describedby }"
          :text="t(expanded ? 'collection.filters.hide' : 'collection.filters.show')"
          class="collection-filters-tooltip"
        >
          <button
            type="button"
            class="collection-filters-toggle"
            :aria-expanded="expanded"
            :aria-controls="panelId"
            :aria-describedby="describedby"
            @click="expanded = !expanded"
          >
            {{ t('collection.filters.title') }}
            <svg
              :class="{ 'collection-filters-arrow-expanded': expanded }"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
        </ToolbarTooltip>
      </h3>
    </div>
    <Transition
      name="collection-filters-expand"
      @before-enter="showPanel"
      @before-leave="hidePanel"
    >
      <div v-if="expanded" :id="panelId" class="collection-filters-panel">
        <div class="collection-filters-clip">
          <fieldset class="collection-filter-fields" :aria-label="t('collection.filters.title')">
            <label v-if="baseGames.length && (mediaType === '' || mediaType === 4)">
              <span>{{ t('tagFilters.baseGame') }}</span>
              <SelectControl>
                <select v-model="filters.baseGame" name="FilterBaseGame">
                  <option value="">{{ t('collection.filters.all') }}</option>
                  <option v-for="game in baseGames" :key="game.value" :value="game.value">
                    {{ game.label }}
                  </option>
                </select>
              </SelectControl>
            </label>
            <label v-if="(mediaType === '' || mediaType === 5) && artists.length">
              <span>{{ t('music.artist') }}</span>
              <SelectControl>
                <select v-model="filters.artist" name="FilterArtist">
                  <option value="">{{ t('collection.filters.all') }}</option>
                  <option v-for="artist in artists" :key="artist.value" :value="artist.value">
                    {{ artist.label }}
                  </option>
                </select>
              </SelectControl>
            </label>
            <template v-for="kind in ['genres', 'topics', 'mechanics'] as const" :key="kind">
              <label
                v-if="mediaType === '' || (kind === 'genres' ? mediaType !== 4 : mediaType === 4)"
              >
                <span>{{ t(`classifications.${kind}`) }}</span>
                <SelectControl>
                  <select v-model="filters[kind]" :name="`Filter${kind}`">
                    <option value="">{{ t('collection.filters.all') }}</option>
                    <option
                      v-for="option in classifications[kind]"
                      :key="option.value"
                      :value="option.value"
                    >
                      {{ option.label }}
                    </option>
                    <option value="unknown">{{ t('sourceMetadata.unknown') }}</option>
                  </select>
                </SelectControl>
              </label>
            </template>
            <label>
              <span>{{ t('ratings.own') }}</span>
              <SelectControl>
                <select v-model="filters.userRating" name="FilterUserRating">
                  <option value="">{{ t('collection.filters.all') }}</option>
                  <option value="unrated">{{ t('ratings.noOwn') }}</option>
                  <option v-for="rating in ratingThresholds" :key="rating" :value="rating">
                    {{ ratingLabel(rating) }}
                  </option>
                </select>
              </SelectControl>
            </label>
            <label>
              <span>{{ t('loans.filter') }}</span>
              <SelectControl>
                <select v-model="filters.loanStatus" name="FilterLoanStatus">
                  <option value="">{{ t('collection.filters.all') }}</option>
                  <option value="loaned">{{ t('loans.onlyLoaned') }}</option>
                </select>
              </SelectControl>
            </label>
            <label v-if="groups.length">
              <span>{{ t(manualGroupTextKey(mediaType, 'filter')) }}</span>
              <SelectControl>
                <select v-model="filters.group" name="FilterGroup">
                  <option value="">{{ t('collection.filters.all') }}</option>
                  <option
                    v-for="group in groups"
                    :key="catalogGroupKey(group)"
                    :value="catalogGroupKey(group)"
                  >
                    {{ group.name }} ({{
                      group.source === 'TV'
                        ? t('sidebar.tvSeries')
                        : group.source === 'LOCAL'
                          ? t(manualGroupTextKey(mediaType, 'local'))
                          : group.source
                    }})
                  </option>
                </select>
              </SelectControl>
            </label>
            <label v-if="allCategories">
              <span>{{ t('collection.category') }}</span>
              <SelectControl>
                <select v-model="filters.category" name="FilterCategory">
                  <option value="">{{ t('sidebar.all') }}</option>
                  <option v-for="entry in mediaCategories" :key="entry.value" :value="entry.value">
                    {{ t(entry.label) }}
                  </option>
                </select>
              </SelectControl>
            </label>
            <template
              v-if="mediaType === 1 || mediaType === 2 || mediaType === 5 || mediaType === 6"
            >
              <label>
                <span>{{ t('itemForm.mediaFormat') }}</span>
                <SelectControl>
                  <select v-model="filters.format" name="FilterFormat">
                    <option value="">{{ t('collection.filters.all') }}</option>
                    <option
                      v-for="entry in mediaType === 6
                        ? bookFormats
                        : mediaType === 5
                          ? musicFormats
                          : mediaFormats"
                      :key="entry.value"
                      :value="entry.value"
                    >
                      {{ optionLabel(entry) }}
                    </option>
                    <option value="unknown">{{ t('sourceMetadata.unknown') }}</option>
                  </select>
                </SelectControl>
              </label>
              <label>
                <span>{{ t('collection.filters.itemType') }}</span>
                <SelectControl>
                  <select v-model="filters.collectionType" name="FilterCollectionType">
                    <option value="">{{ t('collection.filters.all') }}</option>
                    <option value="single">
                      {{
                        t(
                          mediaType === 2
                            ? 'tvOwnership.individualSeasons'
                            : 'collection.filters.single',
                        )
                      }}
                    </option>
                    <option v-if="mediaType === 2" value="completeBox">
                      {{ t('tvOwnership.completeBoxShort') }}
                    </option>
                    <option v-else value="collection">{{ t('mediaCollection.label') }}</option>
                  </select>
                </SelectControl>
              </label>
            </template>
            <template v-if="mediaType === 3">
              <label>
                <span>{{ t('itemForm.platform') }}</span>
                <SelectControl>
                  <select v-model="filters.platform" name="FilterPlatform">
                    <option value="">{{ t('collection.filters.all') }}</option>
                    <option v-for="entry in gamePlatforms" :key="entry.value" :value="entry.value">
                      {{ optionLabel(entry) }}
                    </option>
                    <option value="unknown">{{ t('sourceMetadata.unknown') }}</option>
                  </select>
                </SelectControl>
              </label>
              <label>
                <span>{{ t('itemForm.store') }}</span>
                <SelectControl>
                  <select v-model="filters.store" name="FilterStore">
                    <option value="">{{ t('collection.filters.all') }}</option>
                    <option v-for="entry in gameStores" :key="entry.value" :value="entry.value">
                      {{ optionLabel(entry) }}
                    </option>
                    <option value="none">{{ t('collection.filters.noStore') }}</option>
                  </select>
                </SelectControl>
              </label>
              <label>
                <span>{{ t('collection.copyType') }}</span>
                <SelectControl>
                  <select v-model="filters.copyType" name="FilterCopyType">
                    <option value="">{{ t('collection.filters.all') }}</option>
                    <option value="physical">{{ t('collection.physicalCopy') }}</option>
                    <option value="digital">{{ t('collection.digitalCopy') }}</option>
                    <option value="unknown">{{ t('collection.unknownCopy') }}</option>
                  </select>
                </SelectControl>
              </label>
            </template>
            <template v-if="mediaType === 4">
              <label>
                <span>{{ t('itemForm.gameType') }}</span>
                <SelectControl>
                  <select v-model="filters.gameType" name="FilterGameType">
                    <option value="">{{ t('collection.filters.all') }}</option>
                    <option
                      v-for="entry in boardGameFormats"
                      :key="entry.value"
                      :value="entry.value"
                    >
                      {{ t(entry.label) }}
                    </option>
                    <option value="unknown">{{ t('sourceMetadata.unknown') }}</option>
                  </select>
                </SelectControl>
              </label>
              <label>
                <span>{{ t('bgg.classification') }}</span>
                <SelectControl>
                  <select v-model="filters.boardKind" name="FilterBoardKind">
                    <option value="">{{ t('collection.filters.all') }}</option>
                    <option :value="1">{{ t('bgg.baseGame') }}</option>
                    <option :value="2">{{ t('bgg.expansion') }}</option>
                    <option :value="99">{{ t('common.other') }}</option>
                    <option value="unknown">{{ t('sourceMetadata.unknown') }}</option>
                  </select>
                </SelectControl>
              </label>
            </template>
            <p v-if="allCategories && mediaType === ''" class="collection-filter-hint">
              {{ t('collection.filters.categoryHint') }}
            </p>
            <button
              type="button"
              class="collection-filters-clear"
              :disabled="!active"
              @click="emit('reset')"
            >
              {{ t('collection.filters.clear') }}
            </button>
          </fieldset>
        </div>
      </div>
    </Transition>
  </section>
</template>
