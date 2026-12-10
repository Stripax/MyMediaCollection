import { afterEach, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import CollectionTagScroller from '../CollectionTagScroller.vue'
import ToolbarTooltip from '../ToolbarTooltip.vue'
import fi from '../../lang/fi.json'
import en from '../../lang/en.json'

let wrapper: VueWrapper | undefined
function setup(reduced = true) {
  vi.stubGlobal('matchMedia', () => ({ matches: reduced }))
  wrapper = mount(CollectionTagScroller, {
    slots: { default: '<button>Franchise</button>' },
    global: { plugins: [createI18n({ legacy: false, locale: 'fi', messages: { fi, en } })] },
  })
  const element = wrapper.element as HTMLElement
  Object.defineProperties(element, {
    scrollWidth: { value: 800, configurable: true },
    clientWidth: { value: 200, configurable: true },
    setPointerCapture: { value: vi.fn() },
    hasPointerCapture: { value: () => true },
    releasePointerCapture: { value: vi.fn() },
  })
  return wrapper
}
afterEach(() => {
  wrapper?.unmount()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})
const pointer = { pointerType: 'mouse', pointerId: 1, button: 0, buttons: 1 }

it('fades only edges with hidden tags and updates after scrolling, resizing and content changes', async () => {
  let resize = () => {}
  const disconnect = vi.fn()
  const observe = vi.fn()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resize = callback
      }
      observe = observe
      disconnect = disconnect
    },
  )
  const view = setup()
  await view.trigger('scroll')
  expect(view.classes()).not.toContain('collection-tags-hidden-left')
  expect(view.classes()).toContain('collection-tags-hidden-right')
  await view.trigger('keydown', { key: 'ArrowRight' })
  expect(view.classes()).toContain('collection-tags-hidden-left')
  expect(view.classes()).toContain('collection-tags-hidden-right')
  await view.trigger('keydown', { key: 'End' })
  expect(view.classes()).toContain('collection-tags-hidden-left')
  expect(view.classes()).not.toContain('collection-tags-hidden-right')
  await view.trigger('keydown', { key: 'Home' })
  Object.defineProperty(view.element, 'clientWidth', { value: 800 })
  resize()
  await view.vm.$nextTick()
  expect(view.classes()).not.toContain('collection-tags-hidden-left')
  expect(view.classes()).not.toContain('collection-tags-hidden-right')
  Object.defineProperty(view.element, 'scrollWidth', { value: 1000 })
  resize()
  await view.vm.$nextTick()
  expect(view.classes()).toContain('collection-tags-hidden-right')
  expect(observe).toHaveBeenCalledTimes(2)
  view.unmount()
  wrapper = undefined
  expect(disconnect).toHaveBeenCalledOnce()
})

it('allows ordinary tag clicks but suppresses opening a tag after dragging and clamps scrolling', async () => {
  const view = setup()
  const click = vi.fn()
  view.get('button').element.addEventListener('click', click)
  await view.trigger('pointerdown', { ...pointer, clientX: 200 })
  await view.trigger('pointermove', { ...pointer, clientX: 198 })
  await view.trigger('pointerup', pointer)
  await view.get('button').trigger('click', { detail: 1 })
  expect(click).toHaveBeenCalledTimes(1)
  await view.trigger('pointerdown', { ...pointer, clientX: 200 })
  await view.trigger('pointermove', { ...pointer, clientX: 100 })
  expect(view.element.scrollLeft).toBe(100)
  expect(view.classes()).toContain('collection-tags-dragging')
  await view.trigger('pointermove', { ...pointer, clientX: -900 })
  expect(view.element.scrollLeft).toBe(600)
  await view.trigger('pointerup', pointer)
  expect(view.classes()).not.toContain('collection-tags-dragging')
  await view.get('button').trigger('click', { detail: 1 })
  expect(click).toHaveBeenCalledTimes(1)
  await view.get('button').trigger('click', { detail: 0 })
  expect(click).toHaveBeenCalledTimes(2)
  await view.trigger('pointerdown', { ...pointer, clientX: 100 })
  await view.trigger('pointerup', pointer)
  await view.get('button').trigger('click', { detail: 1 })
  expect(click).toHaveBeenCalledTimes(3)
})

it('supports keyboard scrolling and leaves touch gestures to the browser', async () => {
  const view = setup()
  await view.trigger('keydown', { key: 'ArrowRight' })
  expect(view.element.scrollLeft).toBe(120)
  await view.trigger('keydown', { key: 'End' })
  expect(view.element.scrollLeft).toBe(600)
  await view.trigger('keydown', { key: 'Home' })
  expect(view.element.scrollLeft).toBe(0)
  await view.trigger('pointerdown', { ...pointer, pointerType: 'touch', clientX: 200 })
  await view.trigger('pointermove', { ...pointer, pointerType: 'touch', clientX: 100 })
  expect(view.element.scrollLeft).toBe(0)
  expect(view.classes()).not.toContain('collection-tags-dragging')
})

it('eases scrolling over animation frames and cancels animation when unmounted', async () => {
  const frames: FrameRequestCallback[] = []
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback))
  const cancel = vi.fn()
  vi.stubGlobal('cancelAnimationFrame', cancel)
  const view = setup(false)
  await view.trigger('keydown', { key: 'ArrowRight' })
  expect(view.element.scrollLeft).toBe(0)
  frames.shift()!(0)
  expect(view.element.scrollLeft).toBeGreaterThan(0)
  expect(view.element.scrollLeft).toBeLessThan(120)
  view.unmount()
  wrapper = undefined
  expect(cancel).toHaveBeenCalled()
})

it('places tag tooltips outside the scroll clipping area and hides them while scrolling', async () => {
  wrapper = mount(ToolbarTooltip, {
    props: { text: 'Franchise', portal: true },
    slots: { default: '<button>Tag</button>' },
    attachTo: document.body,
  })
  await wrapper.trigger('mouseenter')
  const tooltip = document.body.querySelector<HTMLElement>('[role="tooltip"]')!
  expect(tooltip.textContent).toBe('Franchise')
  expect(tooltip.style.position).toBe('fixed')
  expect(wrapper.element.contains(tooltip)).toBe(false)
  window.dispatchEvent(new Event('scroll'))
  await wrapper.vm.$nextTick()
  expect(document.body.querySelector('[role="tooltip"]')).toBeNull()
})
