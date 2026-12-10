<script setup lang="ts">
import { demoEnabled } from '../demo/transport'
import { apiRequest } from '../demo/transport'
import { computed, nextTick, onBeforeUnmount, ref, useId } from 'vue'
import { Dialog } from '@ark-ui/vue/dialog'
import { useI18n } from 'vue-i18n'
import { bookImage, bookUrl, type BookMetadata } from '../models/books'
import { bookFormats, type CollectionItem } from '../models/collection'
import { catalogPresence } from '../models/catalogPresence'
import { wishlistErrorKey, type WishlistEntry } from '../models/wishlist'
import { readCollectionDefaults } from '../models/collectionDefaults'
import { snackbarElements, useSnackbar } from '../composables/useSnackbar'
import { useAnimatedHeight } from '../composables/useAnimatedHeight'
import ToolbarTooltip from './ToolbarTooltip.vue'
import { serviceLogos } from '../models/serviceLogos'
import SelectControl from './SelectControl.vue'
import StarRating from './StarRating.vue'
import BookDetails from './BookDetails.vue'
import CoverPreview from './CoverPreview.vue'
import ManualFranchiseField from './ManualFranchiseField.vue'
import BookSeriesNumberField from './BookSeriesNumberField.vue'
import type { ManualGroupSelection } from '../models/catalogGroups'
import GoogleBooksAttribution from './GoogleBooksAttribution.vue'
import '../style/collection-item-dialog.css'
import '../style/tmdb.css'
import '../style/books.css'
const props = defineProps<{ wishlist?: boolean; hideTrigger?: boolean }>()
const emit = defineEmits<{ saved: [] }>()
const formId = useId()
const manualGroups = ref<ManualGroupSelection[]>([])
const seriesNumber = ref<number | null>(null)
const manualFranchiseField = ref<InstanceType<typeof ManualFranchiseField> | null>(null)
const { t } = useI18n({ useScope: 'global' })
const { show } = useSnackbar()
const open = ref(false),
  busy = ref(false),
  saving = ref(false),
  query = ref(''),
  error = ref(''),
  page = ref(1),
  hasNext = ref(false)
const selected = ref<BookMetadata | null>(null),
  results = ref<BookMetadata[]>([]),
  name = ref(''),
  format = ref(11),
  info = ref(''),
  rating = ref<number | null>(null)
const wishes = ref<WishlistEntry[]>([]),
  items = ref<CollectionItem[]>([]),
  presenceFailed = ref(false)
const content = ref<{ $el: HTMLElement } | null>(null)
const { reset: resetHeight } = useAnimatedHeight(
  () => content.value?.$el ?? null,
  () => open.value,
)
let request: AbortController | undefined,
  revision = 0,
  transferId: number | null = null,
  focusTarget: HTMLElement | undefined
let pendingSave: { name: string; id?: number; owned: boolean; versionAdded: boolean } | null = null
onBeforeUnmount(() => request?.abort())
const presence = computed(
  () =>
    new Map(
      results.value.map((book) => [
        book.googlebooksId,
        catalogPresence(book, 6, wishes.value, items.value),
      ]),
    ),
)
function prepare() {
  request?.abort()
  revision++
  selected.value = null
  results.value = []
  query.value = ''
  error.value = ''
  busy.value = false
  format.value = readCollectionDefaults().bookFormat ?? 11
  name.value = ''
  info.value = ''
  rating.value = null
  manualGroups.value = []
  seriesNumber.value = null
  transferId = null
  pendingSave = null
  page.value = 1
  hasNext.value = false
  resetHeight()
}
function closed() {
  request?.abort()
  revision++
  busy.value = false
  focusTarget?.focus({ preventScroll: true })
  focusTarget = undefined
  resetHeight()
  if (pendingSave) {
    show(
      props.wishlist
        ? 'wishlist.saved'
        : pendingSave.versionAdded
          ? 'itemForm.versionAdded'
          : 'collection.notifications.saved.books',
      'success',
      { name: pendingSave.name },
      props.wishlist ? undefined : pendingSave.id,
    )
    if (pendingSave.owned) show('wishlist.ownedOtherVersion', 'warning', { name: pendingSave.name })
    pendingSave = null
    emit('saved')
  }
}
function fail(key: string) {
  error.value = key
  show(key, key === 'wishlist.alreadyOwned' ? 'warning' : 'error')
}
async function search(nextPage = 1) {
  if (!query.value.trim() || saving.value) return
  request?.abort()
  request = new AbortController()
  const current = ++revision
  busy.value = true
  error.value = ''
  presenceFailed.value = false
  try {
    const [response, status] = await Promise.all([
      apiRequest(
        `/api/googlebooks/search?${new URLSearchParams({ query: query.value.trim(), page: String(nextPage) })}`,
        { signal: request.signal },
      ),
      props.wishlist
        ? Promise.all(
            ['/api/wishlist', '/api/collection'].map(async (url) => {
              const response = await apiRequest(url, { signal: request!.signal })
              if (!response.ok) throw Error()
              const data = await response.json()
              if (!Array.isArray(data)) throw Error()
              return data
            }),
          ).catch(() => null)
        : Promise.resolve(null),
    ])
    if (current !== revision) return
    if (!response.ok) {
      fail('books.error')
      return
    }
    const data = await response.json()
    results.value = data.results
    page.value = data.page
    hasNext.value = data.hasNextPage
    selected.value = null
    if (props.wishlist) {
      presenceFailed.value = !status
      wishes.value = status?.[0] ?? []
      items.value = status?.[1] ?? []
    }
  } catch {
    if (current === revision && !request?.signal.aborted) fail('books.error')
  } finally {
    if (current === revision) busy.value = false
  }
}
async function select(book: BookMetadata) {
  request?.abort()
  request = new AbortController()
  const current = ++revision
  busy.value = true
  error.value = ''
  try {
    const response = await apiRequest(
      `/api/googlebooks/details?id=${encodeURIComponent(book.googlebooksId!)}`,
      { signal: request.signal },
    )
    if (current !== revision) return
    if (!response.ok) {
      fail('books.error')
      return
    }
    selected.value = await response.json()
    manualGroups.value = []
    seriesNumber.value = null
    name.value = selected.value!.title
  } catch {
    if (current === revision && !request?.signal.aborted) fail('books.error')
  } finally {
    if (current === revision) busy.value = false
  }
}
async function save() {
  if (!selected.value || !name.value.trim() || busy.value || saving.value) return
  if (!props.wishlist && manualFranchiseField.value?.commit() === false) {
    fail('manualFranchises.book.nameRequired')
    return
  }
  saving.value = true
  error.value = ''
  try {
    const body = props.wishlist
      ? {
          name: name.value.trim(),
          mediaType: 6,
          mediaFormat: format.value,
          info: info.value,
          source: 'googlebooks',
          metadata: selected.value,
        }
      : {
          googlebooksId: selected.value.googlebooksId,
          item: {
            name: name.value.trim(),
            mediaType: 6,
            mediaFormat: format.value,
            info: info.value,
            userRating: rating.value,
            book: { seriesNumber: seriesNumber.value },
            ...(manualGroups.value.length ? { manualGroups: manualGroups.value } : {}),
            ...(transferId ? { wishlistId: transferId } : {}),
          },
        }
    const response = await apiRequest(
      props.wishlist ? '/api/wishlist' : '/api/googlebooks/import',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    )
    if (!response.ok) {
      fail(
        props.wishlist
          ? await wishlistErrorKey(response)
          : response.status === 409
            ? 'wishlist.alreadyOwned'
            : 'books.error',
      )
      return
    }
    const saved = await response.json()
    pendingSave = {
      name: name.value,
      id: saved.id,
      owned: saved.alreadyInCollection === true,
      versionAdded: saved.versionAdded === true,
    }
    open.value = false
  } catch {
    fail('books.error')
  } finally {
    saving.value = false
  }
}
async function openWish(entry: WishlistEntry, target?: HTMLElement) {
  if (demoEnabled.value) {
    show('demo.searchUnavailable', 'error')
    return
  }
  if (!entry.metadata || !('googlebooksId' in entry.metadata) || open.value) return
  prepare()
  focusTarget = target
  open.value = true
  await nextTick()
  selected.value = entry.metadata
  name.value = entry.name
  format.value = entry.mediaFormat ?? 11
  info.value = entry.info ?? ''
  transferId = entry.id
}
defineExpose({ openWish })
</script>
<template>
  <ToolbarTooltip
    v-if="demoEnabled && !hideTrigger"
    v-slot="{ describedby }"
    :text="t('books.addTooltip')"
  >
    <button
      type="button"
      class="positive-button catalog-add-button books-add-button"
      :aria-describedby="describedby"
      @click="show('demo.searchUnavailable', 'error')"
    >
      <img
        :src="serviceLogos.googlebooks"
        class="catalog-button-logo"
        alt=""
        aria-hidden="true"
      />{{ t('books.add') }}
    </button>
  </ToolbarTooltip>
  <Dialog.Root
    v-if="!demoEnabled"
    v-model:open="open"
    :persistent-elements="snackbarElements()"
    :close-on-escape="!saving"
    :close-on-interact-outside="!saving"
    lazy-mount
  >
    <ToolbarTooltip v-if="!hideTrigger" v-slot="{ describedby }" :text="t('books.addTooltip')"
      ><Dialog.Trigger
        type="button"
        class="positive-button catalog-add-button books-add-button"
        :aria-describedby="describedby"
        @click="prepare"
        ><img
          :src="serviceLogos.googlebooks"
          class="catalog-button-logo"
          alt=""
          aria-hidden="true"
        />{{ t('books.add') }}</Dialog.Trigger
      ></ToolbarTooltip
    >
    <Teleport to="body"
      ><Transition name="item-modal" @after-leave="closed"
        ><div v-if="open" class="item-dialog-layer">
          <Dialog.Backdrop class="item-dialog-backdrop" :hidden="false" /><Dialog.Positioner
            class="item-dialog-positioner"
            ><Dialog.Content ref="content" class="item-dialog books-dialog" :hidden="false">
              <Dialog.Title class="item-dialog-title">{{
                t(wishlist ? 'books.wishTitle' : 'books.add')
              }}</Dialog.Title
              ><Dialog.Description class="item-dialog-description">{{
                t('books.description')
              }}</Dialog.Description>
              <form class="item-form books-search" autocomplete="off" @submit.prevent="search()">
                <label class="item-form-field"
                  ><span>{{ t('books.searchLabel') }}</span
                  ><input
                    v-model="query"
                    name="BooksQuery"
                    type="search"
                    maxlength="200"
                    required
                    :disabled="saving" /></label
                ><button type="submit" :disabled="busy || saving || !query.trim()">
                  {{ t('books.search') }}
                </button>
              </form>
              <p v-if="busy" role="status">{{ t('books.loading') }}</p>
              <p v-if="error" role="alert">{{ t(error) }}</p>
              <p v-if="presenceFailed">{{ t('wishlist.presenceUnavailable') }}</p>
              <div v-if="!selected" class="books-results">
                <ul class="tmdb-results">
                  <li v-for="book in results" :key="book.googlebooksId!">
                    <button
                      type="button"
                      class="tmdb-result"
                      :disabled="busy || saving"
                      @click="select(book)"
                    >
                      <img
                        v-if="bookImage(book.imageUrl)"
                        :src="bookImage(book.imageUrl)!"
                        alt=""
                        class="tmdb-result-poster"
                      /><span
                        ><strong>{{ book.title }}</strong
                        ><span class="tmdb-result-year"
                          >{{ book.authors.join(', ') }} · {{ book.publishedDate }}</span
                        ><span v-if="wishlist" class="catalog-presence-badges"
                          ><span
                            v-if="presence.get(book.googlebooksId)?.wished"
                            class="catalog-presence-badge catalog-presence-wished"
                            >{{ t('wishlist.onWishlist') }}</span
                          ><span
                            v-if="presence.get(book.googlebooksId)?.owned"
                            class="catalog-presence-badge catalog-presence-owned"
                            >{{ t('wishlist.inCollection') }}</span
                          ></span
                        ></span
                      >
                    </button>
                  </li>
                </ul>
                <p v-if="!busy && query && !results.length">{{ t('books.noResults') }}</p>
                <nav v-if="page > 1 || hasNext" class="tmdb-pagination">
                  <button type="button" :disabled="busy || page <= 1" @click="search(page - 1)">
                    ‹</button
                  ><span>{{ page }}</span
                  ><button type="button" :disabled="busy || !hasNext" @click="search(page + 1)">
                    ›
                  </button>
                </nav>
              </div>
              <div v-else class="books-dialog-body">
                <div class="tmdb-selected books-preview">
                  <CoverPreview
                    v-if="bookImage(selected.imageUrl)"
                    :src="bookImage(selected.imageUrl)!"
                    :name="selected.title"
                  >
                    <ToolbarTooltip
                      v-slot="{ describedby }"
                      :text="t('books.openSource')"
                      class="cover-tooltip catalog-cover-tooltip"
                      portal
                      ><a
                        :href="bookUrl(selected)"
                        target="_blank"
                        rel="noopener noreferrer"
                        :aria-describedby="describedby"
                        :aria-label="t('books.openSource')"
                        class="collection-cover-link"
                        ><img :src="bookImage(selected.imageUrl)!" alt="" /></a
                    ></ToolbarTooltip>
                  </CoverPreview>
                  <div class="books-preview-details">
                    <strong>{{ selected.title }}</strong>
                    <BookDetails v-if="!wishlist" :book="selected" />
                  </div>
                </div>
                <form
                  :id="formId"
                  class="item-form books-options"
                  autocomplete="off"
                  @submit.prevent="save"
                >
                  <fieldset class="item-form-fields" :disabled="saving">
                    <button type="button" class="books-change-button" @click="selected = null">
                      {{ t('books.change') }}</button
                    ><label class="item-form-field"
                      ><span>{{ t('itemForm.name') }}</span
                      ><input v-model="name" name="Name" maxlength="300" required /></label
                    ><ManualFranchiseField
                      v-if="!wishlist"
                      ref="manualFranchiseField"
                      v-model="manualGroups"
                      :media-type="6"
                      :session-key="`${open}:${selected.googlebooksId}`"
                    /><BookSeriesNumberField v-if="!wishlist" v-model="seriesNumber" /><label
                      class="item-form-field"
                      ><span>{{ t('itemForm.mediaFormat') }}</span
                      ><SelectControl
                        ><select v-model.number="format" name="MediaFormat">
                          <option
                            v-for="option in bookFormats"
                            :key="option.value"
                            :value="option.value"
                          >
                            {{ t(option.label) }}
                          </option>
                        </select></SelectControl
                      ></label
                    ><StarRating v-if="!wishlist" v-model="rating" editable /><label
                      class="item-form-field"
                      ><span>{{ t('itemForm.info') }}</span
                      ><textarea v-model="info" name="Info" rows="3" maxlength="10000" />
                    </label>
                  </fieldset>
                </form>
              </div>
              <div class="item-dialog-actions">
                <Dialog.CloseTrigger type="button" class="item-dialog-cancel" :disabled="saving">{{
                  t('itemForm.close')
                }}</Dialog.CloseTrigger
                ><button
                  v-if="selected"
                  type="submit"
                  :form="formId"
                  class="item-dialog-primary"
                  :disabled="saving || busy || !name.trim()"
                >
                  {{ t('itemForm.add') }}
                </button>
              </div>
              <GoogleBooksAttribution /> </Dialog.Content
          ></Dialog.Positioner></div></Transition
    ></Teleport>
  </Dialog.Root>
</template>
