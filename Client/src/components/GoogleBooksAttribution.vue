<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import ServiceAttribution from './ServiceAttribution.vue'
import { serviceLogos } from '../models/serviceLogos'
const { t } = useI18n({ useScope: 'global' })
const logo = serviceLogos.googlebooks
</script>
<template>
  <ServiceAttribution
    label="Google Books"
    href="https://books.google.com/"
    :logo="logo"
    logo-alt="Google"
    :text="t('books.attribution')"
  />
</template>
