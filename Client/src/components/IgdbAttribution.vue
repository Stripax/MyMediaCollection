<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { serviceLogos } from '../models/serviceLogos'
import ServiceAttribution from './ServiceAttribution.vue'
defineProps<{ notice?: string }>()
const { t } = useI18n({ useScope: 'global' })
const logo = serviceLogos.igdb
</script>

<template>
  <ServiceAttribution
    :label="t('igdb.credits')"
    href="https://www.igdb.com"
    :logo="logo"
    logo-alt="IGDB"
    :text="t('igdb.attribution')"
    :notice="notice"
  />
</template>
