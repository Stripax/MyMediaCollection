<script setup lang="ts">
import { apiRequest } from '../demo/transport'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import CatalogImportDialog from './CatalogImportDialog.vue'
import CollectionDragHandle from './CollectionDragHandle.vue'
import { useCatalogGroupReorder } from '../composables/useCatalogGroupReorder'
import type { CollectionItem } from '../models/collection'
import { igdbCoverUrl, type IgdbResult } from '../models/igdb'

const props = defineProps<{
  groupId: number
  items: CollectionItem[]
  previewedId?: number | null
}>()
const emit = defineEmits<{ 'select-owned': [id: number]; saved: []; preview: [game: IgdbResult] }>()
const { t } = useI18n({ useScope: 'global' })
const games = ref<IgdbResult[]>([])
const loading = ref(false)
const failed = ref(false)
const page = ref(1)
const requestedPage = ref(1)
const hasNextPage = ref(false)
const {
  items: orderedGames,
  list,
  draggedIndex,
  dropIndex,
  start,
  over,
  drop,
  end,
  move,
} = useCatalogGroupReorder(
  () => games.value,
  () => `IGDB:${props.groupId}:games:page:${page.value}`,
  (game) => game.igdbId,
)
const importer = ref<InstanceType<typeof CatalogImportDialog> | null>(null)
let request: AbortController | undefined
const owned = computed(
  () =>
    new Map(
      props.items
        .filter((item) => item.mediaType === 3 && item.igdbId)
        .map((item) => [item.igdbId!, item.id]),
    ),
)

async function load(target = 1) {
  request?.abort()
  const controller = new AbortController()
  request = controller
  requestedPage.value = target
  loading.value = true
  failed.value = false
  games.value = []
  try {
    const response = await apiRequest(
      `/api/igdb/franchises/${props.groupId}/games?page=${target}`,
      {
        signal: controller.signal,
      },
    )
    if (!response.ok) throw new Error('Franchise unavailable')
    const result: { page: number; hasNextPage: boolean; results: IgdbResult[] } =
      await response.json()
    if (!Array.isArray(result.results)) throw new Error('Invalid franchise response')
    if (!controller.signal.aborted) {
      games.value = result.results
      page.value = result.page
      hasNextPage.value = result.hasNextPage
    }
  } catch {
    if (!controller.signal.aborted) failed.value = true
  } finally {
    if (request === controller) loading.value = false
  }
}
watch(
  () => props.groupId,
  () => {
    page.value = 1
    hasNextPage.value = false
    void load()
  },
  { immediate: true },
)
onBeforeUnmount(() => request?.abort())
</script>

<template>
  <section ref="list" class="catalog-group-catalog" :aria-label="t('catalogGroups.allGames')">
    <strong>{{ t('catalogGroups.allGames') }}</strong>
    <small v-if="games.length > 1">{{ t('catalogGroups.reorderPageHint') }}</small>
    <p v-if="loading" role="status">{{ t('catalogGroups.loadingGames') }}</p>
    <p v-else-if="failed" role="alert">
      {{ t('catalogGroups.gamesError') }}
      <button type="button" @click="load(requestedPage)">{{ t('catalogGroups.retry') }}</button>
    </p>
    <p v-else-if="!games.length">{{ t('catalogGroups.noGames') }}</p>
    <TransitionGroup v-else name="collection-content" tag="ul" class="catalog-group-catalog-list">
      <li
        v-for="(game, index) in orderedGames"
        :key="game.igdbId"
        :data-game-id="game.igdbId"
        :data-collection-index="index"
        :class="{
          'collection-entry-dragging': draggedIndex === index,
          'collection-entry-drop-target': dropIndex === index && draggedIndex !== index,
        }"
        @dragover="over(index, $event)"
        @drop="drop(index, $event)"
      >
        <CollectionDragHandle
          :index="index"
          :count="orderedGames.length"
          @click="
            owned.has(game.igdbId)
              ? emit('select-owned', owned.get(game.igdbId)!)
              : emit('preview', game)
          "
          @start="start(index, $event)"
          @end="end"
          @move="move(index, $event)"
        />
        <img
          v-if="igdbCoverUrl(game.coverImageId)"
          :src="igdbCoverUrl(game.coverImageId)!"
          alt=""
          width="40"
          height="60"
          loading="lazy"
        />
        <div class="catalog-group-catalog-title">
          <button
            type="button"
            class="catalog-group-preview-name"
            :aria-pressed="previewedId === game.igdbId"
            @click="
              owned.has(game.igdbId)
                ? emit('select-owned', owned.get(game.igdbId)!)
                : emit('preview', game)
            "
          >
            {{ game.title }}
          </button>
          <small v-if="game.releaseDate">{{ game.releaseDate.slice(0, 4) }}</small>
          <small v-if="owned.has(game.igdbId)">{{ t('catalogGroups.owned') }}</small>
        </div>
        <button
          v-if="!owned.has(game.igdbId)"
          type="button"
          class="positive-button"
          :aria-label="t('catalogGroups.addGame', { name: game.title })"
          @click="importer?.openGame(game, $event.currentTarget as HTMLElement)"
        >
          {{ t('itemForm.add') }}
        </button>
      </li>
    </TransitionGroup>
    <nav
      v-if="page > 1 || hasNextPage"
      class="catalog-group-pagination"
      :aria-label="t('catalogGroups.gamePages')"
    >
      <button type="button" :disabled="loading || page <= 1" @click="load(page - 1)">
        {{ t('igdb.previous') }}
      </button>
      <span aria-live="polite">{{ t('igdb.page', { page }) }}</span>
      <button type="button" :disabled="loading || !hasNextPage" @click="load(page + 1)">
        {{ t('igdb.next') }}
      </button>
    </nav>
    <CatalogImportDialog
      ref="importer"
      category="videoGames"
      source="igdb"
      hide-trigger
      @saved="emit('saved')"
    />
  </section>
</template>
