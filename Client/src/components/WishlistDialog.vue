<script setup lang="ts">
import { apiRequest } from '../demo/transport'
import { Dialog } from '@ark-ui/vue/dialog'
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BookImportDialog from './BookImportDialog.vue'
import CatalogImportDialog from './CatalogImportDialog.vue'
import CollectionItemDialog from './CollectionItemDialog.vue'
import WishlistItemDialog from './WishlistItemDialog.vue'
import CollectionInfoDialog from './CollectionInfoDialog.vue'
import ToolbarTooltip from './ToolbarTooltip.vue'
import ToolbarIcon from './ToolbarIcon.vue'
import { useTableRowLeave } from '../composables/useTableRowLeave'
import { wishlistOwnedItems, groupWishlist } from '../models/catalogPresence'
import { useSnackbar, snackbarElements } from '../composables/useSnackbar'
import { useCollectionRefresh } from '../composables/useCollectionRefresh'
import {
  wishCover,
  wishCategory,
  wishInfoItem,
  wishSourceUrl,
  type WishlistEntry,
} from '../models/wishlist'
import { itemSourceName, itemSourceTooltip } from '../models/itemSources'
import {
  mediaFormats,
  musicFormats,
  bookFormats,
  boardGameFormats,
  gamePlatforms,
  mediaCategories,
  otherOption,
  itemVersions,
  versionFormats,
  type CollectionItem,
} from '../models/collection'
import '../style/collection-table.css'
import '../style/wishlist.css'
const { beforeLeave, afterLeave, cancel } = useTableRowLeave()
const { t } = useI18n({ useScope: 'global' })
const { show } = useSnackbar(),
  { refresh } = useCollectionRefresh()
const open = ref(false),
  loading = ref(false),
  failed = ref(false)
const entries = ref<WishlistEntry[]>([])
const selectedWishes = ref<Record<number, number>>({})
let nextRowId = 0
const groups = ref<{ rowId: number; wishes: WishlistEntry[] }[]>([])
watch(
  entries,
  (entries) => {
    const claimed = new Set<number>()
    groups.value = groupWishlist(entries).map((wishes) => {
      const rowId =
        groups.value.find(
          (group) =>
            !claimed.has(group.rowId) &&
            group.wishes.some((previous) => wishes.some((wish) => wish.id === previous.id)),
        )?.rowId ?? ++nextRowId
      claimed.add(rowId)
      return { rowId, wishes }
    })
  },
  { flush: 'sync' },
)
const rows = computed(() =>
  groups.value.map(({ rowId, wishes }) => {
    const first = wishes[0]!
    const active = wishes.find((wish) => wish.id === selectedWishes.value[rowId]) ?? first
    return { ...active, rowId, wishes }
  }),
)
const ownedItems = ref<CollectionItem[]>([])
const ownedFailed = ref(false)
const ownedEditing = ref<CollectionItem | null>(null)
const ownedEditor = ref<InstanceType<typeof CollectionItemDialog> | null>(null)
const ownedCategory = computed(
  () =>
    mediaCategories.find((category) => category.value === ownedEditing.value?.mediaType)?.id ??
    'all',
)
const ownedVersions = computed(
  () =>
    new Map(
      entries.value.map((entry) => [
        entry.id,
        wishlistOwnedItems(entry, ownedItems.value).flatMap((item) =>
          itemVersions(item).flatMap((version) =>
            (item.mediaType === 3 ? [null] : versionFormats(version)).map((format) => ({
              key: `${item.id}-${version.id}-${format}`,
              item,
              versionId: version.id,
              label: variant({
                mediaType: item.mediaType,
                mediaFormat: format,
                platform: version.platform ?? null,
              }),
            })),
          ),
        ),
      ]),
    ),
)
async function editOwned(item: CollectionItem, versionId: number, target: HTMLElement) {
  ownedEditing.value = item
  await nextTick()
  ownedEditor.value?.openEditor(addTrigger.value ?? target, versionId)
}
const editOpen = ref(false),
  editing = ref<WishlistEntry | null>(null)
const deleting = ref<WishlistEntry | null>(null),
  deleteOpen = ref(false),
  deletingBusy = ref(false)
const transferEntry = ref<WishlistEntry | null>(null)
const addTrigger = ref<HTMLButtonElement | null>(null)
const books = ref<InstanceType<typeof BookImportDialog> | null>(null)
const manual = ref<InstanceType<typeof CollectionItemDialog> | null>(null)
const tmdb = ref<InstanceType<typeof CatalogImportDialog> | null>(null),
  igdb = ref<InstanceType<typeof CatalogImportDialog> | null>(null),
  discogs = ref<InstanceType<typeof CatalogImportDialog> | null>(null),
  bgg = ref<InstanceType<typeof CatalogImportDialog> | null>(null)
const transferCategory = computed(() =>
  transferEntry.value ? wishCategory(transferEntry.value) : 'all',
)
async function load() {
  loading.value = true
  failed.value = false
  ownedFailed.value = false
  try {
    const [response, owned] = await Promise.all([
      apiRequest('/api/wishlist'),
      apiRequest('/api/collection')
        .then(async (response) => {
          if (!response.ok) throw Error('Failed')
          const items = await response.json()
          if (!Array.isArray(items)) throw Error('Failed')
          return items as CollectionItem[]
        })
        .catch(() => {
          ownedFailed.value = true
          return [] as CollectionItem[]
        }),
    ])
    if (!response.ok) throw Error('Failed')
    entries.value = await response.json()
    ownedItems.value = owned
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
watch(open, (value) => {
  if (value) void load()
  else cancel()
})
function edit(entry: WishlistEntry | null) {
  editing.value = entry
  editOpen.value = true
}
function variant(entry: Pick<WishlistEntry, 'mediaType' | 'mediaFormat' | 'platform'>) {
  const options =
    entry.mediaType === 6
      ? bookFormats
      : entry.mediaType === 5
        ? musicFormats
        : entry.mediaType === 3
          ? gamePlatforms
          : entry.mediaType === 4
            ? boardGameFormats
            : mediaFormats
  const option = options.find(
    (option) => option.value === (entry.mediaType === 3 ? entry.platform : entry.mediaFormat),
  )
  if (entry.mediaType === 6 && option) return t(option.label)
  if (entry.mediaType === 5 && option && option.value !== otherOption)
    return t(`music.formats.${option.value}`)
  return !option
    ? '—'
    : entry.mediaType === 4
      ? t(option.label)
      : option.value === otherOption
        ? t('common.other')
        : option.label
}
function category(entry: WishlistEntry) {
  return t(
    mediaCategories.find((category) => category.value === entry.mediaType)?.label ?? 'sidebar.all',
  )
}
async function transfer(entry: WishlistEntry) {
  transferEntry.value = entry
  await nextTick()
  if (!entry.source) manual.value?.openWish(entry, addTrigger.value ?? undefined)
  else if (entry.source === 'googlebooks')
    await books.value?.openWish(entry, addTrigger.value ?? undefined)
  else
    await { tmdb: tmdb.value, igdb: igdb.value, bgg: bgg.value, discogs: discogs.value }[
      entry.source
    ]?.openWish(entry, addTrigger.value ?? undefined)
}
function transferred() {
  refresh()
  void load()
}
async function remove() {
  if (!deleting.value || deletingBusy.value) return
  deletingBusy.value = true
  try {
    const response = await apiRequest(`/api/wishlist/${deleting.value.id}`, { method: 'DELETE' })
    if (!response.ok) throw Error('Failed')
    show('wishlist.deleted', 'error', { name: deleting.value.name })
    deleteOpen.value = false
    await load()
  } catch {
    show('wishlist.error', 'error')
  } finally {
    deletingBusy.value = false
  }
}
const paths = {
  add: 'M12 5v14M5 12h14',
}
</script>
<template>
  <Dialog.Root v-model:open="open" :persistent-elements="snackbarElements()" lazy-mount>
    <ToolbarTooltip v-slot="{ describedby }" :text="t('wishlist.openTooltip')">
      <Dialog.Trigger class="wishlist-link" type="button" :aria-describedby="describedby"
        ><ToolbarIcon name="heart" /><span>{{ t('wishlist.title') }}</span></Dialog.Trigger
      >
    </ToolbarTooltip>
    <Teleport to="body"
      ><Transition name="item-modal"
        ><div v-if="open" class="item-dialog-layer">
          <Dialog.Backdrop class="item-dialog-backdrop" :hidden="false" /><Dialog.Positioner
            class="item-dialog-positioner"
            ><Dialog.Content class="item-dialog wishlist-dialog" :hidden="false">
              <Dialog.Title class="item-dialog-title">{{ t('wishlist.title') }}</Dialog.Title
              ><Dialog.Description class="item-dialog-description">{{
                t('wishlist.description')
              }}</Dialog.Description>
              <div class="wishlist-add-actions">
                <button ref="addTrigger" type="button" class="positive-button" @click="edit(null)">
                  <span aria-hidden="true">＋</span> {{ t('wishlist.addManual') }}</button
                ><CatalogImportDialog
                  nested
                  category="all"
                  source="tmdb"
                  wishlist
                  @saved="load"
                /><CatalogImportDialog
                  nested
                  category="videoGames"
                  source="igdb"
                  wishlist
                  @saved="load"
                /><CatalogImportDialog
                  nested
                  category="boardGames"
                  source="bgg"
                  wishlist
                  @saved="load"
                />
                <CatalogImportDialog
                  nested
                  category="music"
                  source="discogs"
                  wishlist
                  @saved="load"
                />
                <BookImportDialog wishlist @saved="load" />
              </div>
              <p v-if="loading" role="status">{{ t('wishlist.loading') }}</p>
              <p v-if="failed" role="alert">
                {{ t('wishlist.error') }}
                <button type="button" @click="load">{{ t('catalogGroups.retry') }}</button>
              </p>
              <div class="wishlist-table-scroll">
                <p v-if="ownedFailed" role="status">{{ t('wishlist.ownedUnavailable') }}</p>
                <table class="collection-table wishlist-table">
                  <thead>
                    <tr>
                      <th>{{ t('itemForm.name') }}</th>
                      <th>{{ t('itemForm.category') }}</th>
                      <th>{{ t('wishlist.variant') }}</th>
                      <th>{{ t('collection.actions') }}</th>
                    </tr>
                  </thead>
                  <TransitionGroup
                    tag="tbody"
                    name="collection-row"
                    @before-leave="beforeLeave"
                    @after-leave="afterLeave"
                    @leave-cancelled="afterLeave"
                  >
                    <tr
                      v-for="entry in rows"
                      :key="entry.rowId"
                      :data-wish-id="entry.id"
                      class="collection-item-row"
                    >
                      <td>
                        <div class="wishlist-name">
                          <ToolbarTooltip
                            v-if="wishCover(entry)"
                            v-slot="{ describedby }"
                            :text="t(itemSourceTooltip(wishInfoItem(entry)))"
                            :disabled="!wishSourceUrl(entry)"
                            class="cover-tooltip wishlist-cover-tooltip"
                            portal
                          >
                            <component
                              :is="wishSourceUrl(entry) ? 'a' : 'span'"
                              class="collection-cover-link"
                              :href="wishSourceUrl(entry)"
                              :target="wishSourceUrl(entry) ? '_blank' : undefined"
                              :rel="wishSourceUrl(entry) ? 'noopener noreferrer' : undefined"
                              :aria-describedby="describedby"
                              :aria-label="
                                wishSourceUrl(entry)
                                  ? t('sourceMetadata.openSource', {
                                      name: entry.name,
                                      source: itemSourceName(wishInfoItem(entry)),
                                    })
                                  : undefined
                              "
                            >
                              <img
                                :src="wishCover(entry)!"
                                :alt="wishSourceUrl(entry) ? '' : entry.name"
                                loading="lazy"
                              />
                            </component> </ToolbarTooltip
                          ><span v-else class="wishlist-cover-space" />
                          <div class="wishlist-name-details">
                            <span class="wishlist-name-text" :title="entry.name">{{
                              entry.name
                            }}</span>
                            <div v-if="entry.wishes.length > 1" class="wishlist-desired-tags">
                              <ToolbarTooltip
                                v-for="wish in entry.wishes"
                                :key="wish.id"
                                v-slot="{ describedby }"
                                :text="t('wishlist.selectVersion', { version: variant(wish) })"
                                portal
                              >
                                <button
                                  type="button"
                                  class="wishlist-desired-tag"
                                  :aria-pressed="wish.id === entry.id"
                                  :aria-describedby="describedby"
                                  @click="selectedWishes[entry.rowId] = wish.id"
                                >
                                  {{ variant(wish) }}
                                </button>
                              </ToolbarTooltip>
                            </div>
                            <div class="wishlist-owned-tags">
                              <ToolbarTooltip
                                v-for="version in ownedVersions.get(entry.id)"
                                :key="version.key"
                                v-slot="{ describedby }"
                                :text="t('wishlist.editOwnedVersion', { version: version.label })"
                                portal
                              >
                                <button
                                  type="button"
                                  class="wishlist-owned-tag"
                                  :aria-describedby="describedby"
                                  :aria-label="
                                    t('wishlist.editOwnedVersion', { version: version.label })
                                  "
                                  @click="
                                    editOwned(
                                      version.item,
                                      version.versionId,
                                      $event.currentTarget as HTMLElement,
                                    )
                                  "
                                >
                                  {{ t('wishlist.ownedVersion', { version: version.label }) }}
                                </button>
                              </ToolbarTooltip>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>{{ category(entry) }}</td>
                      <td>
                        {{ entry.wishes.length > 1 ? t('wishlist.multiple') : variant(entry) }}
                      </td>
                      <td>
                        <div class="collection-row-actions wishlist-row-actions">
                          <CollectionInfoDialog :item="wishInfoItem(entry)" />
                          <ToolbarTooltip
                            v-for="action in ['edit', 'add', 'remove'] as const"
                            :key="action"
                            v-slot="{ describedby }"
                            :text="t(`wishlist.actions.${action}`)"
                            portal
                            ><button
                              type="button"
                              class="wishlist-action"
                              :class="[
                                `wishlist-action-${action}`,
                                action === 'edit'
                                  ? 'collection-edit-button collection-icon-button'
                                  : '',
                                action === 'remove'
                                  ? 'collection-delete-button collection-icon-button'
                                  : '',
                              ]"
                              :aria-label="t(`wishlist.actions.${action}`)"
                              :aria-describedby="describedby"
                              @click="
                                action === 'edit'
                                  ? edit(entry)
                                  : action === 'add'
                                    ? transfer(entry)
                                    : ((deleting = entry), (deleteOpen = true))
                              "
                            >
                              <ToolbarIcon
                                v-if="action !== 'add'"
                                :name="action === 'edit' ? 'wrench' : 'trash'"
                              />
                              <svg
                                v-else
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="1.7"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                aria-hidden="true"
                              >
                                <path :d="paths.add" />
                              </svg></button
                          ></ToolbarTooltip>
                        </div>
                      </td>
                    </tr>
                  </TransitionGroup>
                </table>
                <p v-if="!loading && !entries.length && !failed">{{ t('wishlist.empty') }}</p>
              </div>
              <div class="item-dialog-actions">
                <Dialog.CloseTrigger type="button" class="item-dialog-cancel">{{
                  t('catalogGroups.close')
                }}</Dialog.CloseTrigger>
              </div>
              <BookImportDialog ref="books" hide-trigger @saved="transferred" />
              <WishlistItemDialog v-model:open="editOpen" :entry="editing" @saved="load" />
              <CollectionItemDialog
                v-if="ownedEditing"
                ref="ownedEditor"
                nested
                hide-trigger
                :item="ownedEditing"
                :items="ownedItems"
                :category="ownedCategory"
                @saved="transferred"
                @closed="ownedEditing = null"
              />
              <CollectionItemDialog
                nested
                ref="manual"
                :category="transferCategory"
                hide-trigger
                @saved="transferred"
              />
              <CatalogImportDialog
                nested
                ref="discogs"
                category="music"
                source="discogs"
                hide-trigger
                @saved="transferred"
              />
              <CatalogImportDialog
                nested
                ref="tmdb"
                category="all"
                source="tmdb"
                hide-trigger
                @saved="transferred"
              /><CatalogImportDialog
                nested
                ref="igdb"
                category="videoGames"
                source="igdb"
                hide-trigger
                @saved="transferred"
              /><CatalogImportDialog
                nested
                ref="bgg"
                category="boardGames"
                source="bgg"
                hide-trigger
                @saved="transferred"
              />
              <Dialog.Root
                v-model:open="deleteOpen"
                :close-on-escape="!deletingBusy"
                :close-on-interact-outside="!deletingBusy"
                lazy-mount
                ><Teleport to="body"
                  ><Transition name="item-modal"
                    ><div v-if="deleteOpen" class="item-dialog-layer">
                      <Dialog.Backdrop
                        class="item-dialog-backdrop"
                        :hidden="false"
                      /><Dialog.Positioner class="item-dialog-positioner"
                        ><Dialog.Content class="item-dialog" :hidden="false"
                          ><Dialog.Title class="item-dialog-title">{{
                            t('wishlist.deleteTitle')
                          }}</Dialog.Title
                          ><Dialog.Description class="item-dialog-description">{{
                            t('wishlist.confirmDelete', { name: deleting?.name ?? '' })
                          }}</Dialog.Description>
                          <div class="item-dialog-actions">
                            <Dialog.CloseTrigger
                              type="button"
                              class="item-dialog-cancel"
                              :disabled="deletingBusy"
                              >{{ t('itemForm.close') }}</Dialog.CloseTrigger
                            ><button
                              type="button"
                              class="collection-delete-confirm"
                              :disabled="deletingBusy"
                              @click="remove"
                            >
                              {{ t('wishlist.actions.remove') }}
                            </button>
                          </div></Dialog.Content
                        ></Dialog.Positioner
                      >
                    </div></Transition
                  ></Teleport
                ></Dialog.Root
              >
            </Dialog.Content></Dialog.Positioner
          >
        </div></Transition
      ></Teleport
    >
  </Dialog.Root>
</template>
