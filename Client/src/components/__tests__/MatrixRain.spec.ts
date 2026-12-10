import { afterEach, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import MatrixRain from '../MatrixRain.vue'

let wrapper: VueWrapper | undefined
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('changes characters while retaining the falling columns and stops when unmounted', async () => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0)
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  wrapper = mount(MatrixRain, { props: { density: 100, characterSpeed: 100 } })
  const column = wrapper.get('.matrix-rain-column')
  const before = column.text()
  const style = column.attributes('style')
  await vi.advanceTimersByTimeAsync(140)
  expect(column.text()).not.toBe(before)
  expect(column.element).toBe(wrapper.get('.matrix-rain-column').element)
  expect(column.attributes('style')).toBe(style)
  expect(wrapper.findAll('.matrix-rain-column')).toHaveLength(48)
  expect(wrapper.attributes('translate')).toBe('no')
  wrapper.unmount()
  wrapper = undefined
  expect(vi.getTimerCount()).toBe(0)
})

it('uses half speed by default, keeps the original speed at 100% and stops character changes at 0%', async () => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0)
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  wrapper = mount(MatrixRain)
  const column = wrapper.get('.matrix-rain-column')
  const before = column.text()
  await vi.advanceTimersByTimeAsync(279)
  expect(column.text()).toBe(before)
  await vi.advanceTimersByTimeAsync(1)
  expect(column.text()).not.toBe(before)
  await wrapper.setProps({ characterSpeed: 100 })
  const halfSpeedText = column.text()
  await vi.advanceTimersByTimeAsync(139)
  expect(column.text()).toBe(halfSpeedText)
  await vi.advanceTimersByTimeAsync(1)
  expect(column.text()).not.toBe(halfSpeedText)
  await wrapper.setProps({ characterSpeed: 0 })
  const stoppedText = column.text()
  await vi.advanceTimersByTimeAsync(1000)
  expect(column.text()).toBe(stoppedText)
  expect(vi.getTimerCount()).toBe(0)
  expect(wrapper.findAll('.matrix-rain-column')).toHaveLength(48)
  await wrapper.setProps({ characterSpeed: 50 })
  await vi.advanceTimersByTimeAsync(280)
  expect(column.text()).not.toBe(stoppedText)
})

it('pauses updates for hidden tabs, zero density and reduced motion', async () => {
  vi.useFakeTimers()
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  let reduced = false
  const media = new EventTarget()
  Object.defineProperty(media, 'matches', { get: () => reduced })
  vi.stubGlobal('matchMedia', () => media)
  wrapper = mount(MatrixRain)
  expect(vi.getTimerCount()).toBe(1)
  hidden.mockReturnValue(true)
  document.dispatchEvent(new Event('visibilitychange'))
  expect(vi.getTimerCount()).toBe(0)
  hidden.mockReturnValue(false)
  document.dispatchEvent(new Event('visibilitychange'))
  expect(vi.getTimerCount()).toBe(1)
  reduced = true
  media.dispatchEvent(new Event('change'))
  expect(vi.getTimerCount()).toBe(0)
  reduced = false
  media.dispatchEvent(new Event('change'))
  expect(vi.getTimerCount()).toBe(1)
  await wrapper.setProps({ density: 0 })
  expect(vi.getTimerCount()).toBe(0)
  await wrapper.setProps({ density: 50 })
  await flushPromises()
  expect(vi.getTimerCount()).toBe(1)
  expect(wrapper.findAll('.matrix-rain-column')).toHaveLength(24)
})
