import { describe, expect, it, vi } from 'vitest'
import { createDemoApi, demoStorageKey } from '../api'
import { emptyMusic } from '../../models/music'
import { emptyBook } from '../../models/books'
import seed from '../collection.json'
import seedWishlist from '../wishlist.json'
import seedLoans from '../loans.json'
import seedHistory from '../version-history.json'
import type { CollectionItem } from '../../models/collection'

function setup() {
  const values = new Map([[demoStorageKey, JSON.stringify({ collection: [], history: [] })]])
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value)
    },
  }
  return { api: createDemoApi(storage), storage }
}
type Api = ReturnType<typeof createDemoApi>
const request = (api: Api, path: string, body: object, method = 'POST') =>
  api.request(path, { method, body: JSON.stringify(body) })
const collection = async (api: Api): Promise<CollectionItem[]> =>
  (await api.request('/api/collection')).json()
const movie = { Name: 'Demo movie', MediaType: 1, MediaFormat: 2, Info: 'Only in this browser' }

describe('Updated demo features', () => {
  it('publishes a larger sample containing all six media types without personal ratings or loans', () => {
    expect(seed.length).toBeGreaterThan(25)
    expect([...new Set(seed.map((item) => item.mediaType))].sort()).toEqual([1, 2, 3, 4, 5, 6])
    const personal: unknown[] = []
    function inspect(value: unknown) {
      if (Array.isArray(value)) value.forEach(inspect)
      else if (value && typeof value === 'object')
        for (const [key, entry] of Object.entries(value)) {
          if (['info', 'userId', 'createdAt', 'updatedAt', 'userRating', 'borrower'].includes(key))
            personal.push(entry)
          else if (key === 'loans')
            personal.push(Array.isArray(entry) && entry.length === 0 ? null : entry)
          else inspect(entry)
        }
    }
    inspect(seed)
    expect(personal.length).toBeGreaterThan(0)
    expect(personal.every((entry) => entry === null)).toBe(true)
  })

  it('stores music metadata and ratings locally and keeps distinct physical formats', async () => {
    const { api, storage } = setup()
    const data = {
      Name: 'Album',
      MediaType: 5,
      MediaFormat: 7,
      Music: {
        ...emptyMusic(),
        artist: 'Demo artist',
        title: 'Album',
        tracklist: [{ position: '1', title: 'First track', duration: '3:00' }],
      },
      UserRating: 4.5,
    }
    const first = await (await request(api, '/api/collection', data)).json()
    expect(first.music.artist).toBe('Demo artist')
    expect(first.music.tracklist).toHaveLength(1)
    expect((await request(api, '/api/collection', { ...data, MediaFormat: 8 })).status).toBe(201)
    expect((await request(api, '/api/collection', data)).status).toBe(409)
    const reloaded = createDemoApi(storage)
    expect((await collection(reloaded)).find((item) => item.id === first.id)?.userRating).toBe(4.5)
    expect(
      (
        await request(
          api,
          `/api/collection/${first.id}`,
          { ...data, ClearUserRating: true, UserRating: null },
          'PUT',
        )
      ).ok,
    ).toBe(true)
    expect((await collection(api)).find((item) => item.id === first.id)?.userRating).toBeNull()
  })

  it('stores book authors, ISBN and series position and merges another book format', async () => {
    const { api } = setup()
    const book = {
      Name: 'Book One',
      MediaType: 6,
      MediaFormat: 11,
      Book: {
        ...emptyBook(),
        title: 'Book One',
        authors: ['Demo Author'],
        isbn: ['9781234567897'],
        seriesNumber: 1.5,
      },
      ManualGroups: [{ name: 'Book series' }],
    }
    const first = await (await request(api, '/api/collection', book)).json()
    const second = await (
      await request(api, `/api/collection/${first.id}/versions`, { ...book, MediaFormat: 13 })
    ).json()
    expect(second.book.seriesNumber).toBe(1.5)
    expect(second.book.authors).toEqual(['Demo Author'])
    expect(second.versions.map((version: { mediaFormat: number }) => version.mediaFormat)).toEqual([
      11, 13,
    ])
    expect(second.manualGroups[0].name).toBe('Book series')
    expect(await (await api.request('/api/catalog-groups?mediaType=6')).json()).toEqual(
      second.manualGroups,
    )
  })

  it('keeps wishlist changes browser-local and transfers a manual wish atomically', async () => {
    const { api, storage } = setup()
    const wish = {
      name: 'Wanted movie',
      mediaType: 1,
      mediaFormat: 6,
      platform: null,
      info: 'Local note',
    }
    const added = await (await request(api, '/api/wishlist', wish)).json()
    expect((await request(api, '/api/wishlist', wish)).status).toBe(409)
    expect(await (await createDemoApi().request('/api/wishlist')).json()).toEqual(seedWishlist)
    expect(await (await createDemoApi(storage).request('/api/wishlist')).json()).toHaveLength(1)
    const saved = await request(api, '/api/collection', {
      Name: wish.name,
      MediaType: 1,
      MediaFormat: 6,
      WishlistId: added.id,
    })
    expect(saved.status).toBe(201)
    expect(await (await api.request('/api/wishlist')).json()).toEqual([])
    expect((await request(api, '/api/wishlist', wish)).status).toBe(409)
    expect((await collection(api))[0]?.name).toBe(wish.name)
  })

  it('records and returns loans, blocks edits and deletions of borrowed copies', async () => {
    const { api, storage } = setup()
    const item = await (await request(api, '/api/collection', movie)).json()
    const loanInput = { collectionItemId: item.id, versionId: 0, borrower: 'Demo visitor' }
    const loan = await (await request(api, '/api/loans', loanInput)).json()
    expect((await request(api, '/api/loans', loanInput)).status).toBe(409)
    expect((await collection(createDemoApi(storage)))[0]?.loans?.[0]?.borrower).toBe('Demo visitor')
    expect(
      (await api.request(`/api/collection/${item.id}?undo=true`, { method: 'DELETE' })).status,
    ).toBe(409)
    expect(
      (await request(api, `/api/collection/${item.id}`, { ...movie, MediaFormat: 1 }, 'PUT'))
        .status,
    ).toBe(409)
    expect((await request(api, `/api/loans/${loan.id}/return`, {})).status).toBe(204)
    expect(await (await api.request('/api/loans')).json()).toEqual([])
    expect((await api.request(`/api/collection/${item.id}`, { method: 'DELETE' })).status).toBe(204)
  })

  it('does not lend digital books and preserves loans when a surviving version becomes primary', async () => {
    const { api } = setup()
    const item = await (await request(api, '/api/collection', movie)).json()
    const added = await (
      await request(api, `/api/collection/${item.id}/versions`, { ...movie, MediaFormat: 1 })
    ).json()
    await request(api, '/api/loans', {
      collectionItemId: item.id,
      versionId: added.versions[1].id,
      borrower: 'Test borrower',
    })
    expect(
      (
        await api.request(`/api/collection/${item.id}/versions/0`, {
          method: 'DELETE',
          headers: { 'If-Match': `"${added.versions[0].deletionToken}"` },
        })
      ).ok,
    ).toBe(true)
    expect((await collection(api))[0]?.loans?.[0]?.versionId).toBe(0)
    const ebook = await (
      await request(api, '/api/collection', {
        Name: 'Ebook',
        MediaType: 6,
        MediaFormat: 13,
        Book: emptyBook(),
      })
    ).json()
    expect(
      (
        await request(api, '/api/loans', {
          collectionItemId: ebook.id,
          versionId: 0,
          borrower: 'Test borrower',
        })
      ).status,
    ).toBe(409)
  })

  it('validates numeric version history and supports deletion undo', async () => {
    const { api } = setup()
    const first = await (
      await request(api, '/api/version-history', {
        versionNumber: '1.2.0',
        description: 'First release',
      })
    ).json()
    expect(
      (
        await request(api, '/api/version-history', {
          versionNumber: '1.2',
          description: 'Equivalent',
        })
      ).status,
    ).toBe(409)
    expect(
      (await request(api, '/api/version-history', { versionNumber: '1.1', description: 'Older' }))
        .status,
    ).toBe(409)
    expect(
      (await request(api, '/api/version-history', { versionNumber: 'v2', description: 'Invalid' }))
        .status,
    ).toBe(400)
    const removed = await (
      await api.request(`/api/version-history/${first.id}?undo=true`, { method: 'DELETE' })
    ).json()
    expect(await (await api.request('/api/version-history')).json()).toEqual([])
    expect(
      (
        await request(api, `/api/version-history/${first.id}/undo-delete`, {
          token: removed.undoToken,
        })
      ).ok,
    ).toBe(true)
    expect(await (await api.request('/api/version-history')).json()).toEqual([first])
  })

  it('resets wishes, loans and own ratings while preserving browser isolation and avoiding network calls', async () => {
    const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network forbidden'))
    try {
      const { api } = setup()
      const item = await (await request(api, '/api/collection', { ...movie, UserRating: 5 })).json()
      await request(api, '/api/loans', {
        collectionItemId: item.id,
        versionId: 0,
        borrower: 'Only local',
      })
      await request(api, '/api/wishlist', {
        name: 'Another title',
        mediaType: 6,
        mediaFormat: 11,
        platform: null,
      })
      api.reset()
      expect(await (await api.request('/api/loans')).json()).toEqual(seedLoans)
      expect(await (await api.request('/api/wishlist')).json()).toEqual(seedWishlist)
      expect(await collection(api)).toHaveLength(seed.length)
      expect(network).not.toHaveBeenCalled()
    } finally {
      network.mockRestore()
    }
  })

  it('loads development test lists, protects borrowed items and restores all seeds independently', async () => {
    const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network forbidden'))
    try {
      const { storage } = setup()
      const a = createDemoApi(storage)
      a.reset()
      const b = createDemoApi()
      expect(seedWishlist.length).toBeGreaterThan(0)
      expect(seedLoans.length).toBeGreaterThan(0)
      expect(await (await a.request('/api/version-history')).json()).toEqual(seedHistory)
      expect(await (await a.request('/api/wishlist')).json()).toEqual(seedWishlist)
      const items = await collection(a)
      for (const loan of seedLoans) {
        const item = items.find((item) => item.id === loan.collectionItemId)!
        expect(item.loans).toContainEqual(loan)
        expect(item.versions?.some((version) => version.id === loan.versionId)).toBe(true)
        expect((await a.request(`/api/collection/${item.id}`, { method: 'DELETE' })).status).toBe(
          409,
        )
        expect((await request(a, `/api/loans/${loan.id}/return`, {})).status).toBe(204)
      }
      await a.request(`/api/wishlist/${seedWishlist[0]!.id}`, { method: 'DELETE' })
      await a.request(`/api/version-history/${seedHistory[0]!.id}`, { method: 'DELETE' })
      expect(await (await createDemoApi(storage).request('/api/loans')).json()).toEqual([])
      expect(await (await b.request('/api/loans')).json()).toEqual(seedLoans)
      expect(await (await b.request('/api/wishlist')).json()).toEqual(seedWishlist)
      a.reset()
      expect(await (await a.request('/api/loans')).json()).toEqual(seedLoans)
      expect(await (await a.request('/api/wishlist')).json()).toEqual(seedWishlist)
      expect(await (await a.request('/api/version-history')).json()).toEqual(seedHistory)
      expect(network).not.toHaveBeenCalled()
    } finally {
      network.mockRestore()
    }
  })
})
