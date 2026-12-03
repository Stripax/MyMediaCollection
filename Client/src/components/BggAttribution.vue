<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { serviceLogos } from '../models/serviceLogos'
import ServiceAttribution from './ServiceAttribution.vue'
defineProps<{ notice?: string }>()
const { t } = useI18n({ useScope: 'global' })
const logo = serviceLogos.bgg
</script>

<template>
  <ServiceAttribution
    :label="t('bgg.credits')"
    href="https://boardgamegeek.com"
    :logo="logo"
    logo-alt="Powered by BGG"
    :text="t('bgg.attribution')"
    :notice="notice"
  />
</template>
