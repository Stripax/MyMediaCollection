import { computed, ref } from 'vue'

export type ItemNameLanguage = 'auto' | 'fi' | 'en'
const language = ref<ItemNameLanguage>('auto')
const storageKey = 'mmc-item-name-language'

export function loadItemNameLanguage() {
  try {
    const saved = localStorage.getItem(storageKey)
    language.value = saved === 'fi' || saved === 'en' ? saved : 'auto'
  } catch {
    // Keep the session choice when browser storage is unavailable.
  }
}

export function resolveItemNameLanguage(locale: string) {
  return language.value === 'auto' ? (locale.startsWith('fi') ? 'fi' : 'en') : language.value
}

export function useItemNameLanguage() {
  return computed({
    get: () => language.value,
    set: (value: ItemNameLanguage) => {
      language.value = value
      try {
        localStorage.setItem(storageKey, value)
      } catch {
        /* The choice still works for this session. */
      }
    },
  })
}
