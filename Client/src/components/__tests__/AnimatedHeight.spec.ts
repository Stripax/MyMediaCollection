import { afterEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref, shallowRef, type EffectScope } from 'vue'
import { useAnimatedHeight } from '../../composables/useAnimatedHeight'

let scope: EffectScope | undefined
afterEach(() => {
  scope?.stop()
  document.body.innerHTML = ''
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function setup(reduced = false) {
  vi.useFakeTimers()
  const element = document.createElement('div')
  document.body.append(element)
  let height = 200
  let renderedHeight = 240
  Object.defineProperty(element, 'offsetHeight', { get: () => height })
  vi.stubGlobal('getComputedStyle', () => ({ height: `${renderedHeight}px` }))
  const media = { matches: reduced, addEventListener: vi.fn(), removeEventListener: vi.fn() }
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => media),
  )
  let resize!: ResizeObserverCallback
  const disconnect = vi.fn()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: ResizeObserverCallback) {
        resize = callback
      }
      observe = vi.fn()
      disconnect = disconnect
    },
  )
  const animations: { cancel: ReturnType<typeof vi.fn>; onfinish: (() => void) | null }[] = []
  const animate = vi.fn(() => {
    const animation = { cancel: vi.fn(), onfinish: null as (() => void) | null }
    animations.push(animation)
    return animation
  })
  Object.defineProperty(element, 'animate', { value: animate, configurable: true })
  const target = shallowRef(element)
  const enabled = ref(true)
  scope = effectScope()
  const controls = scope.run(() =>
    useAnimatedHeight(
      () => target.value,
      () => enabled.value,
    ),
  )!
  return {
    element,
    enabled,
    animate,
    animations,
    media,
    disconnect,
    controls,
    setHeight(value: number) {
      height = value
    },
    setRenderedHeight(value: number) {
      renderedHeight = value
    },
    resize() {
      resize([], {} as ResizeObserver)
    },
  }
}

describe('content height animation', () => {
  it('animates growing and shrinking and returns to natural auto height', async () => {
    const view = setup()
    expect(view.animate).not.toHaveBeenCalled()
    view.setHeight(360)
    view.resize()
    await vi.advanceTimersByTimeAsync(20)
    expect(view.animate).toHaveBeenLastCalledWith(
      [{ height: '200px' }, { height: '360px' }],
      expect.objectContaining({ duration: 250 }),
    )
    expect(view.element.style.overflow).toBe('hidden')
    view.animations[0]!.onfinish!()
    await vi.advanceTimersByTimeAsync(20)
    expect(view.element.style.height).toBe('')
    expect(view.element.style.overflow).toBe('')
    view.setHeight(180)
    view.resize()
    await vi.advanceTimersByTimeAsync(20)
    expect(view.animate).toHaveBeenLastCalledWith(
      [{ height: '360px' }, { height: '180px' }],
      expect.anything(),
    )
  })

  it('ignores animation resize feedback but retargets asynchronous content from the current height', async () => {
    const view = setup()
    view.setHeight(360)
    view.resize()
    await vi.advanceTimersByTimeAsync(20)
    view.resize()
    await vi.advanceTimersByTimeAsync(20)
    expect(view.animate).toHaveBeenCalledTimes(1)
    view.setHeight(480)
    view.element.textContent = 'New asynchronously loaded description'
    await vi.advanceTimersByTimeAsync(20)
    expect(view.animations[0]!.cancel).toHaveBeenCalledOnce()
    expect(view.animate).toHaveBeenLastCalledWith(
      [{ height: '240px' }, { height: '480px' }],
      expect.anything(),
    )
  })

  it('respects reduced motion without locking the natural height', async () => {
    const view = setup(true)
    view.setHeight(360)
    view.resize()
    await vi.advanceTimersByTimeAsync(20)
    expect(view.animate).not.toHaveBeenCalled()
    expect(view.element.style.height).toBe('')
    view.media.matches = false
    view.setHeight(180)
    view.resize()
    await vi.advanceTimersByTimeAsync(20)
    expect(view.animate).toHaveBeenLastCalledWith(
      [{ height: '360px' }, { height: '180px' }],
      expect.anything(),
    )
  })

  it('freezes a closing modal until its fade ends and cleans up observers and frames', async () => {
    const view = setup()
    view.setHeight(360)
    view.resize()
    await vi.advanceTimersByTimeAsync(20)
    view.enabled.value = false
    await nextTick()
    expect(view.disconnect).toHaveBeenCalled()
    expect(view.element.style.height).toBe('240px')
    expect(view.animations[0]!.cancel).toHaveBeenCalledOnce()
    view.controls.reset()
    expect(view.element.style.height).toBe('')
    expect(view.element.style.overflow).toBe('')
    view.resize()
    await vi.advanceTimersByTimeAsync(500)
    expect(view.animate).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('keeps auto sizing when animation support is unavailable', async () => {
    const view = setup()
    Object.defineProperty(view.element, 'animate', { value: undefined })
    view.setHeight(360)
    view.resize()
    await vi.advanceTimersByTimeAsync(20)
    expect(view.element.style.height).toBe('')
    expect(view.element.style.overflow).toBe('')
  })
})
