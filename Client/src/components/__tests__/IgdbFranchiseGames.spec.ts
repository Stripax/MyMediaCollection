import { afterEach, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import IgdbFranchiseGames from '../IgdbFranchiseGames.vue'
import fi from '../../lang/fi.json'
import en from '../../lang/en.json'

let wrapper: VueWrapper | undefined
afterEach(() => {
  wrapper?.unmount()
  vi.unstubAllGlobals()
})
const plugins = () => [createI18n({ legacy: false, locale: 'fi', messages: { fi, en } })]
const game = {
  igdbId: 7,
  title: 'Game',
  overview: 'Overview',
  coverImageId: 'cover',
  releaseDate: '2020-01-01',
  platforms: ['Nintendo Switch'],
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

it('pages through games, retries the failed page, and opens an owned game by provider ID', async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(json({ page: 1, hasNextPage: true, results: [game] }))
    .mockResolvedValueOnce(json({}, 503))
    .mockResolvedValueOnce(
      json({ page: 2, hasNextPage: false, results: [{ ...game, igdbId: 8, title: 'Next game' }] }),
    )
    .mockResolvedValueOnce(json({ page: 1, hasNextPage: true, results: [game] }))
  vi.stubGlobal('fetch', request)
  wrapper = mount(IgdbFranchiseGames, {
    props: {
      groupId: 99,
      items: [
        {
          id: 20,
          name: 'Custom title',
          mediaType: 3,
          mediaFormat: null,
          info: null,
          igdbId: 7,
          platform: 26,
        },
      ],
    },
    global: { plugins: plugins() },
  })
  await flushPromises()
  expect(wrapper.get('[data-game-id="7"]').text()).toContain(fi.catalogGroups.owned)
  expect(wrapper.get('img').attributes('src')).toContain('/cover.jpg')
  await wrapper.get('[data-game-id="7"] .catalog-group-preview-name').trigger('click')
  expect(wrapper.emitted('select-owned')).toEqual([[20]])
  const nav = () => wrapper!.get('.catalog-group-pagination')
  expect(nav().findAll('button')[0]!.element).toHaveProperty('disabled', true)
  await nav().findAll('button')[1]!.trigger('click')
  await flushPromises()
  expect(wrapper.get('[role="alert"]').text()).toContain(fi.catalogGroups.gamesError)
  await wrapper.get('[role="alert"] button').trigger('click')
  await flushPromises()
  expect(request.mock.calls[2]![0]).toBe('/api/igdb/franchises/99/games?page=2')
  expect(wrapper.find('[data-game-id="7"]').exists()).toBe(false)
  expect(wrapper.get('[data-game-id="8"]').text()).not.toContain(fi.catalogGroups.owned)
  expect(nav().findAll('button')[1]!.element).toHaveProperty('disabled', true)
  await nav().findAll('button')[0]!.trigger('click')
  await flushPromises()
  expect(wrapper.find('[data-game-id="7"]').exists()).toBe(true)
})

it('ignores stale requests after changing franchises and aborts on unmount', async () => {
  const resolve: Array<(response: Response) => void> = []
  const signals: AbortSignal[] = []
  const request = vi.fn((_path: string, options: RequestInit) => {
    signals.push(options.signal as AbortSignal)
    return new Promise<Response>((done) => resolve.push(done))
  })
  vi.stubGlobal('fetch', request)
  wrapper = mount(IgdbFranchiseGames, {
    props: { groupId: 99, items: [] },
    global: { plugins: plugins() },
  })
  await wrapper.setProps({ groupId: 100 })
  expect(signals[0]!.aborted).toBe(true)
  expect(request.mock.calls[1]![0]).toBe('/api/igdb/franchises/100/games?page=1')
  resolve[1]!(json({ page: 1, hasNextPage: false, results: [] }))
  await flushPromises()
  expect(wrapper.text()).toContain(fi.catalogGroups.noGames)
  resolve[0]!(json({ page: 1, hasNextPage: true, results: [game] }))
  await flushPromises()
  expect(wrapper.find('[data-game-id="7"]').exists()).toBe(false)
  wrapper.unmount()
  wrapper = undefined
  expect(signals[1]!.aborted).toBe(true)
})
