import { ref } from 'vue'

const open = ref(false)
const selectedItemId = ref<number | null>(null)
export function useLoanList() {
  return {
    open,
    selectedItemId,
    show: (itemId?: number) => {
      selectedItemId.value = itemId ?? null
      open.value = true
    },
  }
}
