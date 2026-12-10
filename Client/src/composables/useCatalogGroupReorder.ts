import { ref, watch } from 'vue'
import { useCollectionReorder } from './useCollectionReorder'

export function useCatalogGroupReorder<T>(
  source: () => T[],
  key: () => string | null,
  identify: (item: T) => number,
  compare?: (a: T, b: T) => number,
) {
  const items = ref<T[]>([]) as import('vue').Ref<T[]>
  let currentKey: string | null = null
  let order: number[] = []
  function read(value: string) {
    try {
      const saved: unknown = JSON.parse(
        localStorage.getItem(`collection-franchise-order:${value}`) ?? '[]',
      )
      return Array.isArray(saved) && saved.every((id) => Number.isSafeInteger(id) && id > 0)
        ? [...new Set(saved as number[])]
        : []
    } catch {
      return []
    }
  }
  const reorder = useCollectionReorder(items, () => {
    order = items.value.map(identify)
    if (currentKey) {
      try {
        localStorage.setItem(`collection-franchise-order:${currentKey}`, JSON.stringify(order))
      } catch {
        /* Reordering still works when storage is unavailable. */
      }
    }
  })
  watch(
    [key, source],
    ([value, entries]) => {
      if (value !== currentKey) {
        currentKey = value
        order = value ? read(value) : []
      }
      const rank = new Map(order.map((id, index) => [id, index]))
      items.value = [...entries].sort(
        (a, b) =>
          (compare?.(a, b) ?? 0) ||
          (rank.get(identify(a)) ?? Number.MAX_SAFE_INTEGER) -
            (rank.get(identify(b)) ?? Number.MAX_SAFE_INTEGER),
      )
      reorder.end()
    },
    { immediate: true },
  )
  return { items, ...reorder }
}
