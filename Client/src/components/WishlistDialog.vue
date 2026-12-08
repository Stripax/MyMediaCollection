<script setup lang="ts">
import { Dialog } from '@ark-ui/vue/dialog'
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import CatalogImportDialog from './CatalogImportDialog.vue'
import CollectionItemDialog from './CollectionItemDialog.vue'
import WishlistItemDialog from './WishlistItemDialog.vue'
import CollectionInfoDialog from './CollectionInfoDialog.vue'
import ToolbarTooltip from './ToolbarTooltip.vue'
import ToolbarIcon from './ToolbarIcon.vue'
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
  boardGameFormats,
  gamePlatforms,
  mediaCategories,
  otherOption,
} from '../models/collection'
import '../style/wishlist.css'
const { t } = useI18n({ useScope: 'global' })
const { show } = useSnackbar(),
  { refresh } = useCollectionRefresh()
const open = ref(false),
  loading = ref(false),
  failed = ref(false)
const entries = ref<WishlistEntry[]>([])
const editOpen = ref(false),
  editing = ref<WishlistEntry | null>(null)
const deleting = ref<WishlistEntry | null>(null),
  deleteOpen = ref(false),
  deletingBusy = ref(false)
const transferEntry = ref<WishlistEntry | null>(null)
const addTrigger = ref<HTMLButtonElement | null>(null)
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
  try {
    const response = await fetch('/api/wishlist')
    if (!response.ok) throw Error('Failed')
    entries.value = await response.json()
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
watch(open, (value) => {
  if (value) void load()
})
function edit(entry: WishlistEntry | null) {
  editing.value = entry
  editOpen.value = true
}
function variant(entry: WishlistEntry) {
  const options =
    entry.mediaType === 5
      ? musicFormats
      : entry.mediaType === 3
        ? gamePlatforms
        : entry.mediaType === 4
          ? boardGameFormats
          : mediaFormats
  const option = options.find(
    (option) => option.value === (entry.mediaType === 3 ? entry.platform : entry.mediaFormat),
  )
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
    const response = await fetch(`/api/wishlist/${deleting.value.id}`, { method: 'DELETE' })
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
    <Dialog.Trigger class="wishlist-link" type="button">{{ t('wishlist.title') }}</Dialog.Trigger>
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
              </div>
              <p v-if="loading" role="status">{{ t('wishlist.loading') }}</p>
              <p v-if="failed" role="alert">
                {{ t('wishlist.error') }}
                <button type="button" @click="load">{{ t('catalogGroups.retry') }}</button>
              </p>
              <div class="wishlist-table-scroll">
                <table class="collection-table wishlist-table">
                  <thead>
                    <tr>
                      <th>{{ t('itemForm.name') }}</th>
                      <th>{{ t('itemForm.category') }}</th>
                      <th>{{ t('wishlist.variant') }}</th>
                      <th>{{ t('collection.actions') }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="entry in entries" :key="entry.id" :data-wish-id="entry.id">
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
                          ><span v-else class="wishlist-cover-space" /><span
                            class="wishlist-name-text"
                            :title="entry.name"
                            >{{ entry.name }}</span
                          >
                        </div>
                      </td>
                      <td>{{ category(entry) }}</td>
                      <td>{{ variant(entry) }}</td>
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
                  </tbody>
                </table>
                <p v-if="!loading && !entries.length && !failed">{{ t('wishlist.empty') }}</p>
              </div>
              <div class="item-dialog-actions">
                <Dialog.CloseTrigger type="button" class="item-dialog-cancel">{{
                  t('catalogGroups.close')
                }}</Dialog.CloseTrigger>
              </div>
              <WishlistItemDialog v-model:open="editOpen" :entry="editing" @saved="load" />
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
