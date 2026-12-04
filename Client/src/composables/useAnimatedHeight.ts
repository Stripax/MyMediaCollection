import { onScopeDispose, watch } from 'vue'

// Measure the natural auto height, then animate between pixel heights. Returning
// to auto after each animation keeps scroll limits and responsive layout intact.
export function useAnimatedHeight(target: () => HTMLElement | null, enabled: () => boolean) {
  let stop = () => {}
  let frozen: { element: HTMLElement; height: string; overflow: string } | undefined

  function reset() {
    stop()
    if (frozen) {
      frozen.element.style.height = frozen.height
      frozen.element.style.overflow = frozen.overflow
      frozen = undefined
    }
  }

  watch(
    [target, enabled],
    ([element, active], _, onCleanup) => {
      if (!element || !active) return
      reset()
      let previous = element.offsetHeight
      let frame: number | undefined
      let animation: Animation | undefined
      let disposed = false
      const originalHeight = element.style.height
      const originalOverflow = element.style.overflow
      const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
      const currentHeight = () => Number.parseFloat(getComputedStyle(element).height) || previous

      function schedule() {
        if (disposed || frame !== undefined) return
        frame = requestAnimationFrame(update)
      }
      function update() {
        frame = undefined
        if (disposed || !element!.isConnected) return
        const from = animation ? currentHeight() : previous
        if (animation) {
          animation.onfinish = null
          animation.cancel()
          animation = undefined
        }
        element!.style.overflow = originalOverflow
        const next = element!.offsetHeight
        previous = next
        if (
          !from ||
          !next ||
          Math.abs(next - from) < 1 ||
          reducedMotion?.matches ||
          !element!.animate
        )
          return
        element!.style.overflow = 'hidden'
        animation = element!.animate([{ height: `${from}px` }, { height: `${next}px` }], {
          duration: 250,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        })
        animation.onfinish = () => {
          animation = undefined
          element!.style.overflow = originalOverflow
          schedule()
        }
      }

      const resize =
        typeof ResizeObserver === 'undefined'
          ? undefined
          : new ResizeObserver(() => {
              // Height animation itself emits resize events; do not restart it every frame.
              if (!animation) schedule()
            })
      resize?.observe(element)
      const mutations = new MutationObserver(schedule)
      mutations.observe(element, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['class', 'hidden'],
      })
      window.addEventListener('resize', schedule)
      reducedMotion?.addEventListener('change', schedule)
      stop = () => {
        disposed = true
        if (frame !== undefined) cancelAnimationFrame(frame)
        resize?.disconnect()
        mutations.disconnect()
        window.removeEventListener('resize', schedule)
        reducedMotion?.removeEventListener('change', schedule)
        if (animation) {
          const height = currentHeight()
          animation.onfinish = null
          animation.cancel()
          animation = undefined
          // Keep a closing modal at its current height until its fade-out finishes.
          element.style.height = `${height}px`
          frozen = { element, height: originalHeight, overflow: originalOverflow }
        } else element.style.overflow = originalOverflow
      }
      onCleanup(() => stop())
    },
    { flush: 'post', immediate: true },
  )
  onScopeDispose(reset)
  return { reset }
}
