import { afterEach, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import TmdbCollectionMovies from '../TmdbCollectionMovies.vue'
import { useItemDescriptionLanguage } from '../../composables/useItemDescriptionLanguage'
import fi from '../../lang/fi.json'
import en from '../../lang/en.json'

let wrapper: VueWrapper | undefined
afterEach(() => {
  wrapper?.unmount()
  useItemDescriptionLanguage().value = 'auto'
  vi.unstubAllGlobals()
})
const plugins = () => [createI18n({ legacy: false, locale: 'fi', messages: { fi, en } })]
it('previews missing movies with an English overview fallback and ignores fallback after leaving preview', async () => {
  const movies = [8, 9].map((tmdbId) => ({
    tmdbId,
    title: `Elokuva ${tmdbId}`,
    originalTitle: 'Original',
    overview: '',
    language: 'fi-FI',
    mediaType: 1,
    posterPath: '/preview.jpg',
    releaseDate: null,
  }))
  const resolve: Array<(response: Response) => void> = []
  const signals: AbortSignal[] = []
  const request = vi.fn(async (path: string, options?: RequestInit) => {
    if (path.includes('/collections/')) return new Response(JSON.stringify(movies))
    signals.push(options!.signal as AbortSignal)
    return new Promise<Response>((done) => resolve.push(done))
  })
  vi.stubGlobal('fetch', request)
  wrapper = mount(TmdbCollectionMovies, {
    props: { groupId: 99, items: [], previewedId: null },
    global: { plugins: plugins() },
  })
  await flushPromises()
  await wrapper.get('[data-movie-id="8"] .catalog-group-preview-name').trigger('click')
  await wrapper.setProps({ previewedId: 8 })
  expect(signals[0]!.aborted).toBe(false)
  resolve[0]!(
    new Response(JSON.stringify({ ...movies[0], language: 'en-US', overview: 'English overview' })),
  )
  await flushPromises()
  expect(wrapper.emitted('preview')?.slice(-1)[0]).toEqual([
    {
      ...movies[0],
      overview: 'English overview',
      localizedOverviews: { fi: '', en: 'English overview' },
    },
  ])
  await wrapper.get('[data-movie-id="9"] .catalog-group-preview-name').trigger('click')
  await wrapper.setProps({ previewedId: 9 })
  await wrapper.setProps({ previewedId: null })
  expect(signals[1]!.aborted).toBe(true)
  const count = wrapper.emitted('preview')!.length
  resolve[1]!(new Response(JSON.stringify({ ...movies[1], overview: 'Stale overview' })))
  await flushPromises()
  expect(wrapper.emitted('preview')).toHaveLength(count)
})

it('previews a missing movie in the selected description language without changing its name', async () => {
  useItemDescriptionLanguage().value = 'en'
  const movie = {
    tmdbId: 8,
    title: 'Suomenkielinen nimi',
    originalTitle: 'English name',
    overview: 'Suomenkielinen kuvaus',
    language: 'fi-FI',
    mediaType: 1,
    posterPath: null,
    releaseDate: null,
  }
  const request = vi.fn(
    async (path: string) =>
      new Response(
        JSON.stringify(
          path.includes('/collections/')
            ? [movie]
            : {
                ...movie,
                title: 'English name',
                overview: 'English description',
                language: 'en-US',
              },
        ),
      ),
  )
  vi.stubGlobal('fetch', request)
  wrapper = mount(TmdbCollectionMovies, {
    props: { groupId: 99, items: [], previewedId: 8 },
    global: { plugins: plugins() },
  })
  await flushPromises()
  expect(wrapper.emitted('preview')?.slice(-1)[0]?.[0]).toMatchObject({
    title: 'Suomenkielinen nimi',
    overview: 'English description',
  })
  expect(request.mock.calls.some(([path]) => path.includes('language=en-US'))).toBe(true)
})

it('allows retry after failure and recognizes movies owned in a box', async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(new Response('{}', { status: 503 }))
    .mockResolvedValueOnce(
      new Response(JSON.stringify([{ tmdbId: 7, title: 'Box movie', posterPath: null }])),
    )
  vi.stubGlobal('fetch', request)
  wrapper = mount(TmdbCollectionMovies, {
    props: {
      groupId: 99,
      items: [
        {
          id: 20,
          name: 'Box',
          mediaType: 1,
          mediaFormat: 2,
          info: null,
          isCollection: true,
          collectionContents: [{ name: 'Box movie', tmdbId: 7 }],
        },
      ],
    },
    global: { plugins: plugins() },
  })
  await flushPromises()
  expect(wrapper.get('[role="alert"]').text()).toContain(fi.catalogGroups.moviesError)
  await wrapper.get('[role="alert"] button').trigger('click')
  await flushPromises()
  expect(wrapper.get('[data-movie-id="7"]').text()).toContain(fi.catalogGroups.owned)
  await wrapper.get('[data-movie-id="7"] .catalog-group-preview-name').trigger('click')
  expect(wrapper.emitted('select-owned')).toEqual([[20]])
})

it('ignores stale requests after changing series and aborts on unmount', async () => {
  const resolve: Array<(response: Response) => void> = []
  const signals: AbortSignal[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn((_path: string, options: RequestInit) => {
      signals.push(options.signal as AbortSignal)
      return new Promise<Response>((done) => resolve.push(done))
    }),
  )
  wrapper = mount(TmdbCollectionMovies, {
    props: { groupId: 99, items: [] },
    global: { plugins: plugins() },
  })
  await wrapper.setProps({ groupId: 100 })
  expect(signals[0]!.aborted).toBe(true)
  resolve[1]!(new Response('[]'))
  await flushPromises()
  expect(wrapper.text()).toContain(fi.catalogGroups.noMovies)
  resolve[0]!(new Response(JSON.stringify([{ tmdbId: 1, title: 'Stale' }])))
  await flushPromises()
  expect(wrapper.text()).not.toContain('Stale')
  wrapper.unmount()
  wrapper = undefined
  expect(signals[1]!.aborted).toBe(true)
})
