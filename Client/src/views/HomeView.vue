<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref } from 'vue'
import { demoApi } from '../demo/api'
import { useSnackbar } from '../composables/useSnackbar'
import { useCollectionRefresh } from '../composables/useCollectionRefresh'

const { t } = useI18n({ useScope: 'global' })
const confirming = ref(false)
function reset() {
  try {
    demoApi.reset()
    useCollectionRefresh().refresh()
    useSnackbar().dismiss()
    useSnackbar().show('demo.resetDone', 'success')
    confirming.value = false
  } catch {
    useSnackbar().show('demo.resetError', 'error')
  }
}
</script>

<template>
  <h1>{{ t('header') }}</h1>
  <p class="description">{{ t('description') }}</p>
  <p>{{ t('demo.browserStorage') }}</p>
  <button v-if="!confirming" type="button" @click="confirming = true">{{ t('demo.reset') }}</button>
  <div v-else role="group" :aria-label="t('demo.reset')" class="demo-reset-actions">
    <p>{{ t('demo.resetConfirmation') }}</p>
    <button type="button" @click="reset">{{ t('demo.reset') }}</button>
    <button type="button" @click="confirming = false">{{ t('collection.cancel') }}</button>
  </div>
</template>
