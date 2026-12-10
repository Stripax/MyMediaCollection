<script setup lang="ts">
import { useI18n } from 'vue-i18n'
const number = defineModel<number | null>()
const { t } = useI18n({ useScope: 'global' })
</script>
<template>
  <label class="item-form-field">
    <span>{{ t('books.seriesNumber') }}</span>
    <input
      :value="number ?? ''"
      name="BookSeriesNumber"
      type="number"
      min="1"
      max="1000000"
      step="1"
      @input="
        number =
          ($event.target as HTMLInputElement).value === ''
            ? null
            : Number(($event.target as HTMLInputElement).value)
      "
    />
  </label>
</template>
