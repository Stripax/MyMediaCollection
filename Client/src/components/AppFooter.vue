<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import TmdbAttribution from './TmdbAttribution.vue'
import IgdbAttribution from './IgdbAttribution.vue'
import BggAttribution from './BggAttribution.vue'
import DiscogsAttribution from './DiscogsAttribution.vue'
import GoogleBooksAttribution from './GoogleBooksAttribution.vue'
import '../style/app-footer.css'

const { t } = useI18n({ useScope: 'global' })
const year = new Date().getFullYear()
const author = 'Juha Karjalainen'
</script>

<template>
  <footer class="app-footer">
    <div class="app-footer-inner">
      <section class="app-footer-services" :aria-label="t('footer.sources')">
        <h2 class="app-footer-heading">{{ t('footer.sources') }}</h2>
        <div class="app-footer-service-grid">
          <TmdbAttribution />
          <IgdbAttribution
            notice="This product uses the IGDB API but is not endorsed or certified by IGDB."
          />
          <BggAttribution
            notice="This product uses the BGG API but is not endorsed or certified by BGG."
          />
          <DiscogsAttribution
            notice="This product uses the Discogs API but is not endorsed or certified by Discogs."
          />
          <GoogleBooksAttribution
            notice="This product uses the Google Books API but is not endorsed or certified by Google."
          />
        </div>
      </section>
      <div class="app-footer-meta">
        <p>{{ t('footer.copyright', { year, author }) }}</p>
      </div>
      <p class="app-footer-license-note">
        {{ t('footer.thirdPartyNotice') }}
        <a href="https://opensource.org/license/mit" target="_blank" rel="noopener noreferrer">{{
          t('footer.license')
        }}</a>
      </p>
    </div>
  </footer>
</template>
