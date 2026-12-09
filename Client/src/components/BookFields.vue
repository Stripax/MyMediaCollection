<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { BookMetadata } from '../models/books'
const book = defineModel<BookMetadata>({ required: true })
const { t } = useI18n({ useScope: 'global' })
</script>
<template>
  <div class="item-form-fields">
    <label
      v-for="field in ['subtitle', 'publisher', 'publishedDate', 'language'] as const"
      :key="field"
      class="item-form-field"
      ><span>{{ t(`books.${field}`) }}</span
      ><input
        v-model="book[field]"
        :name="`Book${field}`"
        :maxlength="field === 'language' ? 50 : field === 'publishedDate' ? 40 : 500"
    /></label>
    <label
      v-for="field in ['authors', 'isbn', 'genres'] as const"
      :key="field"
      class="item-form-field"
      ><span>{{ t(`books.${field}`) }}</span
      ><input
        :name="`Book${field}`"
        :value="book[field].join(', ')"
        maxlength="2000"
        @input="
          book[field] = ($event.target as HTMLInputElement).value
            .split(',')
            .map((value) => value.trim())
            .filter(Boolean)
        "
    /></label>
    <label class="item-form-field"
      ><span>{{ t('books.pageCount') }}</span
      ><input
        v-model.number="book.pageCount"
        name="BookPageCount"
        type="number"
        min="0"
        max="100000"
    /></label>
    <label class="item-form-field"
      ><span>{{ t('books.overview') }}</span
      ><textarea v-model="book.overview" name="BookOverview" rows="4" maxlength="30000" />
    </label>
  </div>
</template>
