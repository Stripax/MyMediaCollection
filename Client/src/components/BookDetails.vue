<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { bookGenreNames, type BookMetadata } from '../models/books'
import SourceRatings from './SourceRatings.vue'
defineProps<{ book: BookMetadata }>()
const { t } = useI18n({ useScope: 'global' })
</script>
<template>
  <section class="source-details book-details">
    <h3>{{ t('books.details') }}</h3>
    <dl>
      <div v-if="book.googlebooksId" class="source-details-row source-name-row">
        <dt>{{ t('sourceMetadata.name') }}</dt>
        <dd>{{ book.title || t('sourceMetadata.unknown') }}</dd>
      </div>
      <div
        v-for="field in [
          'subtitle',
          'authors',
          'publisher',
          'publishedDate',
          'isbn',
          'pageCount',
          'language',
          'genres',
        ] as const"
        :key="field"
        class="source-details-row"
      >
        <dt>{{ t(`books.${field}`) }}</dt>
        <dd v-if="field === 'language'">
          {{
            book[field] === 'en'
              ? t('sourceMetadata.english')
              : book[field] === 'fi'
                ? t('sourceMetadata.finnish')
                : t('common.other')
          }}
        </dd>
        <dd v-else-if="field === 'genres'">
          {{ bookGenreNames(book.genres).join(', ') || t('sourceMetadata.unknown') }}
        </dd>
        <dd v-else>
          {{
            Array.isArray(book[field])
              ? (book[field] as string[]).join(', ') || t('sourceMetadata.unknown')
              : book[field] || t('sourceMetadata.unknown')
          }}
        </dd>
      </div>
    </dl>
    <p class="book-overview">{{ book.overview || t('books.noOverview') }}</p>
    <SourceRatings v-if="book.ratings" :ratings="book.ratings" source="Google Books" />
    <p v-if="book.fetchedAt">
      {{ t('books.fetchedAt') }}: {{ new Date(book.fetchedAt).toLocaleDateString() }}
    </p>
  </section>
</template>
