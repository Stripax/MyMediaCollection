import { onBeforeUnmount } from 'vue'

// Let the departing row finish its horizontal slide before closing its gap.
export function useTableRowLeave() {
  const positions = new WeakMap<Element, Map<HTMLElement, DOMRect>>()
  const listeners = new Map<Element, EventListener>()
  const moves = new Map<HTMLElement, Animation>()
  function beforeLeave(element: Element) {
    const row = element as HTMLElement
    const siblings = Array.from(row.parentElement?.children ?? []) as HTMLElement[]
    const capture = () =>
      positions.set(
        row,
        new Map(
          siblings
            .filter(
              (sibling) =>
                sibling !== row && sibling.isConnected && !sibling.hasAttribute('aria-hidden'),
            )
            .map((sibling) => [sibling, sibling.getBoundingClientRect()]),
        ),
      )
    capture()
    const listener = (event: Event) => {
      if (event.target === row) capture()
    }
    listeners.set(row, listener)
    row.addEventListener('transitionend', listener, true)
    row.inert = true
    row.setAttribute('aria-hidden', 'true')
  }
  function afterLeave(element: Element) {
    const rowElement = element as HTMLElement
    const previous = positions.get(element)
    positions.delete(element)
    const listener = listeners.get(element)
    if (listener) element.removeEventListener('transitionend', listener, true)
    listeners.delete(element)
    rowElement.inert = false
    element.removeAttribute('aria-hidden')
    if (element.isConnected || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
      return
    for (const [row, rect] of previous ?? []) {
      if (!row.isConnected || typeof row.animate !== 'function') continue
      moves.get(row)?.cancel()
      const dy = rect.top - row.getBoundingClientRect().top
      if (Math.abs(dy) < 1) continue
      const animation = row.animate(
        [{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }],
        {
          duration: 240,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        },
      )
      moves.set(row, animation)
      animation.onfinish = () => {
        if (moves.get(row) === animation) moves.delete(row)
      }
    }
  }
  function cancel() {
    for (const animation of moves.values()) animation.cancel()
    for (const [row, listener] of listeners)
      row.removeEventListener('transitionend', listener, true)
    moves.clear()
    listeners.clear()
  }
  onBeforeUnmount(cancel)
  return { beforeLeave, afterLeave, cancel }
}
