import { computed, ref } from 'vue'

export type ItemDescriptionLanguage = 'auto' | 'fi' | 'en'
const language = ref<ItemDescriptionLanguage>('auto')
const storageKey = 'mmc-item-description-language'

export function loadItemDescriptionLanguage() {
  try {
    const saved = localStorage.getItem(storageKey)
    language.value = saved === 'fi' || saved === 'en' ? saved : 'auto'
  } catch {
    /* Keep the session choice when storage is unavailable. */
  }
}
export function resolveItemDescriptionLanguage(locale: string) {
  return language.value === 'auto' ? (locale.startsWith('fi') ? 'fi' : 'en') : language.value
}
export function useItemDescriptionLanguage() {
  return computed({
    get: () => language.value,
    set: (value: ItemDescriptionLanguage) => {
      language.value = value
      try {
        localStorage.setItem(storageKey, value)
      } catch {
        /* The choice still works for this session. */
      }
    },
  })
}
