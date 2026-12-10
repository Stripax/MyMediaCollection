import { describe, expect, it, vi } from 'vitest'
import { createDemoApi, demoStorageKey } from '../api'
import seed from '../collection.json'
import type { CollectionItem } from '../../models/collection'

function storage() {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value)
    },
  }
}
const list = async (api: ReturnType<typeof createDemoApi>): Promise<CollectionItem[]> =>
  (await api.request('/api/collection')).json()
const movie = (format = 1) => ({
  Name: 'Demo test title',
  MediaType: 1,
  MediaFormat: format,
  Info: 'Selainmuistiinpano 🟢',
})
const save = (api: ReturnType<typeof createDemoApi>, body: object, id?: number) =>
  api.request(id ? `/api/collection/${id}` : '/api/collection', {
    method: id ? 'PUT' : 'POST',
    body: JSON.stringify(body),
  })

describe('Browser-only demo collection', () => {
  it('accepts undo deletion URLs and restores the item only in the same browser', async () => {
    const browser = storage()
    const api = createDemoApi(browser)
    const item = (await list(api))[0]!
    const deleted = await api.request(`/api/collection/${item.id}?undo=true`, { method: 'DELETE' })
    expect(deleted.status).toBe(200)
    const { undoToken } = await deleted.json()
    expect(typeof undoToken).toBe('string')
    expect((await list(api)).some((entry) => entry.id === item.id)).toBe(false)
    const options = { method: 'POST', body: JSON.stringify({ token: undoToken }) }
    expect(
      (await createDemoApi(storage()).request(`/api/collection/${item.id}/undo-delete`, options))
        .status,
    ).toBe(404)
    const reloaded = createDemoApi(browser)
    expect((await reloaded.request(`/api/collection/${item.id}/undo-delete`, options)).ok).toBe(
      true,
    )
    expect((await list(api)).find((entry) => entry.id === item.id)).toEqual(item)
    expect((await api.request(`/api/collection/${item.id}/undo-delete`, options)).status).toBe(404)
  })

  it('finalizes deletions and rejects undo that would create a duplicate', async () => {
    const api = createDemoApi(storage())
    const item = await (await save(api, movie())).json()
    const deleted = await (
      await api.request(`/api/collection/${item.id}?undo=true`, { method: 'DELETE' })
    ).json()
    const replacement = await (await save(api, movie())).json()
    expect(replacement.id).not.toBe(item.id)
    const options = { method: 'POST', body: JSON.stringify({ token: deleted.undoToken }) }
    expect((await api.request(`/api/collection/${item.id}/undo-delete`, options)).status).toBe(409)
    expect((await api.request(`/api/collection/${item.id}/finalize-delete`, options)).status).toBe(
      204,
    )
    expect((await api.request(`/api/collection/${item.id}/undo-delete`, options)).status).toBe(404)
  })

  it('adds versions through the editor route while preserving shared metadata and notes', async () => {
    const api = createDemoApi(storage())
    const original = (await list(api)).find(
      (item) => item.mediaType === 1 && item.tmdbId && !item.isCollection,
    )!
    const format = [1, 2, 3, 99].find(
      (format) => !original.versions!.some((version) => version.mediaFormat === format),
    )!
    const options = {
      method: 'POST',
      body: JSON.stringify({
        Name: original.name,
        MediaType: 1,
        MediaFormat: format,
        Info: 'New version note',
      }),
    }
    const result = await api.request(`/api/collection/${original.id}/versions`, options)
    expect(result.status).toBe(201)
    const added = await result.json()
    expect(added.tmdbId).toBe(original.tmdbId)
    expect(added.posterPath).toBe(original.posterPath)
    expect(added.versions.slice(0, -1)).toEqual(original.versions)
    expect(added.versions.at(-1).info).toBe('New version note')
    expect((await api.request(`/api/collection/${original.id}/versions`, options)).status).toBe(409)
    expect((await api.request('/api/collection/99999/versions', options)).status).toBe(404)
  })

  it('undoes version removal without reverting later edits to the item or surviving version', async () => {
    const api = createDemoApi(storage())
    const original = await (await save(api, movie(1))).json()
    const added = await (
      await api.request(`/api/collection/${original.id}/versions`, {
        method: 'POST',
        body: JSON.stringify(movie(2)),
      })
    ).json()
    const deleted = await (
      await api.request(`/api/collection/${original.id}/versions/0?undo=true`, {
        method: 'DELETE',
        headers: { 'If-Match': `"${added.versions[0].deletionToken}"` },
      })
    ).json()
    expect(typeof deleted.undoToken).toBe('string')
    expect(deleted.item.versions).toHaveLength(1)
    await save(
      api,
      { ...movie(2), Name: 'Edited after deletion', Info: 'Retain this note' },
      original.id,
    )
    const restored = await (
      await api.request(`/api/collection/${original.id}/versions/undo-delete`, {
        method: 'POST',
        body: JSON.stringify({ token: deleted.undoToken }),
      })
    ).json()
    expect(restored.name).toBe('Edited after deletion')
    expect(restored.info).toBe('Retain this note')
    expect(
      restored.versions.map((version: { mediaFormat: number }) => version.mediaFormat),
    ).toEqual([2, 1])
  })

  it('creates, reuses, links and removes manual franchises without contacting a server', async () => {
    const browser = storage()
    browser.setItem(demoStorageKey, JSON.stringify({ collection: [], history: [] }))
    const api = createDemoApi(browser)
    const first = await (
      await save(api, { ...movie(), ManualGroups: [{ name: ' Demo   franchise ' }] })
    ).json()
    const groups = await (await api.request('/api/catalog-groups?mediaType=1')).json()
    expect(groups).toEqual([{ source: 'LOCAL', id: 1, name: 'Demo franchise' }])
    expect(await (await api.request('/api/catalog-groups?mediaType=3')).json()).toEqual([])
    const second = await (
      await save(api, {
        ...movie(),
        Name: 'Another member',
        ManualGroups: [{ name: 'demo franchise' }],
      })
    ).json()
    expect(second.manualGroups).toEqual(first.manualGroups)
    const third = await (await save(api, { ...movie(), Name: 'Third member' })).json()
    expect(
      (
        await api.request(`/api/collection/${third.id}/catalog-groups`, {
          method: 'POST',
          body: JSON.stringify(groups[0]),
        })
      ).ok,
    ).toBe(true)
    const reloaded = createDemoApi(browser)
    expect((await list(reloaded)).find((item) => item.id === third.id)?.manualGroups).toEqual(
      groups,
    )
    expect((await save(reloaded, { ...movie(), ManualGroups: [] }, first.id)).ok).toBe(true)
    expect((await list(api)).find((item) => item.id === first.id)?.manualGroups).toEqual([])
  })

  it('supports TV franchises and upgrades existing visitor storage without resetting their collection', async () => {
    const browser = storage()
    browser.setItem(demoStorageKey, JSON.stringify({ collection: [], history: [] }))
    const api = createDemoApi(browser)
    expect(await list(api)).toEqual([])
    const first = await (
      await save(api, {
        Name: 'Demo TV series',
        MediaType: 2,
        MediaFormat: 1,
        TvFranchise: { name: 'TV universe' },
      })
    ).json()
    const groups = await (await api.request('/api/tv-franchises')).json()
    expect(groups).toEqual([first.tvFranchise])
    const second = await (
      await save(api, {
        Name: 'Related TV series',
        MediaType: 2,
        MediaFormat: 1,
        TvFranchise: { id: groups[0].id },
      })
    ).json()
    expect(second.tvFranchise).toEqual(first.tvFranchise)
    await save(api, { Name: first.name, MediaType: 2, MediaFormat: 1, TvFranchise: {} }, first.id)
    expect((await list(api)).find((item) => item.id === first.id)?.tvFranchise).toBeNull()
    api.reset()
    expect(await (await api.request('/api/tv-franchises')).json()).toEqual(
      await (await createDemoApi().request('/api/tv-franchises')).json(),
    )
    expect(await list(api)).toHaveLength(seed.length)
  })

  it('isolates visitor A deletions from visitor B and the bundled sample', async () => {
    const a = createDemoApi(storage())
    const b = createDemoApi(storage())
    const first = (await list(a))[0]!
    expect((await a.request(`/api/collection/${first.id}`, { method: 'DELETE' })).status).toBe(204)
    expect(await list(a)).toHaveLength(seed.length - 1)
    expect(await list(b)).toHaveLength(seed.length)
    expect(seed[0]!.id).toBe(first.id)
  })

  it('persists edits across reloads in the same browser and resets only demo data', async () => {
    const browser = storage()
    browser.setItem('mmc-theme', 'black')
    const a = createDemoApi(browser)
    const created = await (await save(a, movie())).json()
    const reload = createDemoApi(browser)
    expect((await list(reload)).find((item) => item.id === created.id)?.name).toBe(
      'Demo test title',
    )
    const response = await save(reload, { ...movie(), Name: 'Edited title' }, created.id)
    expect(response.ok).toBe(true)
    expect((await list(a)).find((item) => item.id === created.id)?.name).toBe('Edited title')
    reload.reset()
    expect(await list(a)).toHaveLength(seed.length)
    expect(browser.getItem('mmc-theme')).toBe('black')
  })

  it('merges distinct formats, rejects duplicates, and preserves the original when editing another version', async () => {
    const api = createDemoApi(storage())
    const original = await (await save(api, movie(1))).json()
    expect((await save(api, movie(1))).status).toBe(409)
    const added = await (await save(api, movie(2))).json()
    expect(added.id).toBe(original.id)
    expect(added.versionAdded).toBe(true)
    expect(added.versions).toHaveLength(2)
    const versionId = added.versions[1].id
    expect(
      (await save(api, { ...movie(3), VersionId: versionId, Info: 'Extra version' }, added.id)).ok,
    ).toBe(true)
    const edited = (await list(api)).find((item) => item.id === added.id)!
    expect(edited.mediaFormat).toBe(1)
    expect(edited.versions?.find((version) => version.id === versionId)?.mediaFormat).toBe(3)
    expect((await save(api, { ...movie(1), VersionId: versionId }, added.id)).status).toBe(409)
  })

  it('checks deletion tokens, promotes a remaining version, and protects the last version', async () => {
    const api = createDemoApi(storage())
    await save(api, movie(1))
    const added = await (await save(api, movie(2))).json()
    const path = `/api/collection/${added.id}/versions/0`
    const token = added.versions[0].deletionToken
    expect(
      (await api.request(path, { method: 'DELETE', headers: { 'If-Match': 'stale' } })).status,
    ).toBe(412)
    const response = await api.request(path, {
      method: 'DELETE',
      headers: { 'If-Match': `"${token}"` },
    })
    expect(response.ok).toBe(true)
    const promoted = await response.json()
    expect(promoted.mediaFormat).toBe(2)
    expect(promoted.versions[0].id).toBe(0)
    const last = await api.request(path, {
      method: 'DELETE',
      headers: { 'If-Match': `"${promoted.versions[0].deletionToken}"` },
    })
    expect(last.status).toBe(409)
    expect((await last.json()).code).toBe('collection_last_version')
  })

  it('keeps exported box metadata and changes the cover without online requests', async () => {
    const api = createDemoApi(storage())
    const box = (await list(api)).find(
      (item) => item.collectionContents && item.collectionContents.length > 1,
    )!
    const cover = box.collectionContents![1]!
    const response = await save(
      api,
      {
        Name: box.name,
        MediaType: box.mediaType,
        MediaFormat: box.mediaFormat,
        IsCollection: true,
        CoverTmdbId: cover.tmdbId,
        CollectionContents: box.collectionContents!.map((member) => ({
          Name: member.name,
          TmdbId: member.tmdbId,
        })),
      },
      box.id,
    )
    const updated = await response.json()
    expect(updated.posterPath).toBe(cover.posterPath)
    expect(updated.collectionContents[1].sourceMetadata).toEqual(cover.sourceMetadata)
  })

  it('stores history changes locally and restores the original history', async () => {
    const browser = storage()
    const api = createDemoApi(browser)
    const initial = await (await api.request('/api/version-history')).json()
    const added = await api.request('/api/version-history', {
      method: 'POST',
      body: JSON.stringify({ versionNumber: '999.0.0', description: 'Local only' }),
    })
    expect(added.status).toBe(201)
    expect(await (await createDemoApi(storage()).request('/api/version-history')).json()).toEqual(
      initial,
    )
    api.reset()
    expect(await (await api.request('/api/version-history')).json()).toEqual(initial)
  })

  it('recovers from invalid storage and reports failed writes without losing the sample', async () => {
    const browser = storage()
    browser.setItem(demoStorageKey, '{broken')
    const api = createDemoApi(browser)
    expect(await list(api)).toHaveLength(seed.length)
    const full = createDemoApi({
      getItem: browser.getItem,
      setItem: () => {
        throw new Error('Quota exceeded')
      },
    })
    expect((await save(full, movie())).status).toBe(503)
    expect(await list(full)).toHaveLength(seed.length)
  })

  it('supports a session in memory when browser storage is unavailable', async () => {
    const api = createDemoApi()
    expect((await save(api, movie())).ok).toBe(true)
    expect(await list(api)).toHaveLength(seed.length + 1)
  })

  it('never sends API requests to the network, including unsupported searches', async () => {
    const network = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network forbidden'))
    try {
      const api = createDemoApi(storage())
      expect(await list(api)).toHaveLength(seed.length)
      expect((await api.request('/api/tmdb/search?query=test')).status).toBe(501)
      expect((await save(api, movie())).ok).toBe(true)
      expect(network).not.toHaveBeenCalled()
    } finally {
      network.mockRestore()
    }
  })

  it('contains no exported personal notes, user identifiers, or collection timestamps', () => {
    const privateValues: unknown[] = []
    function check(value: unknown) {
      if (Array.isArray(value)) value.forEach(check)
      else if (value && typeof value === 'object') {
        for (const [key, entry] of Object.entries(value)) {
          if (['info', 'userId', 'createdAt', 'updatedAt'].includes(key)) privateValues.push(entry)
          else check(entry)
        }
      }
    }
    check(seed)
    expect(privateValues.length).toBeGreaterThan(0)
    expect(privateValues.every((value) => value === null)).toBe(true)
  })
})
