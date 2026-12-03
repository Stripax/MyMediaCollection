<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { serviceLogos } from '../models/serviceLogos'
import ServiceAttribution from './ServiceAttribution.vue'
const { t } = useI18n({ useScope: 'global' })
const logo = serviceLogos.tmdb
</script>

<template>
  <ServiceAttribution
    :label="t('tmdb.credits')"
    href="https://www.themoviedb.org"
    :logo="logo"
    logo-alt="TMDB"
    :text="t('tmdb.attribution')"
    notice="This product uses the TMDB API but is not endorsed or certified by TMDB."
  />
</template>
