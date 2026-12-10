<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { serviceLogos } from '../models/serviceLogos'
import ServiceAttribution from './ServiceAttribution.vue'

defineProps<{ notice?: string }>()
const { t } = useI18n({ useScope: 'global' })
const logo = serviceLogos.discogs
</script>

<template>
  <ServiceAttribution
    :label="t('discogs.credits')"
    href="https://www.discogs.com"
    :logo="logo"
    logo-alt="Discogs"
    :text="t('discogs.attribution')"
    :notice="notice"
  />
</template>
