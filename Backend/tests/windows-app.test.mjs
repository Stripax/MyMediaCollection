// Set MMC_WINDOWS_BUILD to a publish directory, then run: node --test Backend/tests/windows-app.test.mjs
// Every database and profile is temporary. No test reads or writes the user's working collection.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

const publishDirectory = resolve(process.env.MMC_WINDOWS_BUILD ?? process.argv[2] ?? 'artifacts/windows/latest')
const executable = join(publishDirectory, 'MyMediaCollection.exe')
const artifacts = resolve('artifacts/windows-tests')
mkdirSync(artifacts, { recursive: true })

async function unusedPort() {
  const server = createServer()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const port = server.address().port
  await new Promise((done) => server.close(done))
  return port
}
function launch(profile, port, seed, args = [], overrides = {}) {
  const child = spawn(executable, args, {
    cwd: artifacts, windowsHide: true,
    env: { ...process.env, ASPNETCORE_ENVIRONMENT: 'Production',
      LocalApp__DataDirectory: profile, LocalApp__SeedPath: seed,
      LocalApp__Port: String(port), LocalApp__OpenBrowser: 'false', LocalApp__UseUserSecrets: 'false',
      Tmdb__ApiKey: '', Tmdb__ReadAccessToken: '', Igdb__ClientId: '', Igdb__ClientSecret: '', Bgg__ApiKey: '',
      ...overrides },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let output = ''
  child.stdout.on('data', (data) => { output += data })
  child.stderr.on('data', (data) => { output += data })
  return { child, output: () => output }
}
async function ready(process, address) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (process.child.exitCode !== null) throw new Error(process.output())
    try {
      const response = await fetch(`${address}/api/local-app/status`)
      if (response.ok) return
    } catch { /* Wait for the process to listen. */ }
    await new Promise((done) => setTimeout(done, 100))
  }
  throw new Error(`Local Windows app failed to start: ${process.output()}`)
}
async function stop(process) {
  if (process.child.exitCode !== null || process.child.signalCode !== null) return
  const ended = once(process.child, 'exit')
  process.child.kill()
  await ended
}
async function exit(process) {
  const result = process.child.exitCode === null ? await once(process.child, 'exit') : [process.child.exitCode]
  return { code: result[0], output: process.output() }
}

test('published Windows app preserves data and serves the real SPA without Visual Studio', { skip: process.platform !== 'win32', timeout: 60000 }, async (t) => {
  assert.ok(existsSync(executable), 'Set MMC_WINDOWS_BUILD to the published Windows folder')
  const directory = mkdtempSync(join(artifacts, 'local-app-'))
  const seedDirectory = join(directory, 'seed')
  mkdirSync(seedDirectory)
  const seedPath = join(seedDirectory, 'MyMediaCollection.db')
  const source = new DatabaseSync(seedPath)
  source.exec('CREATE TABLE Collection (Id INTEGER PRIMARY KEY, Name TEXT NOT NULL, MediaType INTEGER NOT NULL, MediaFormat INTEGER, Info TEXT);')
  const migrations = fileURLToPath(new URL('../MyMediaCollection.API/Data/Migrations/', import.meta.url))
  for (const migration of readdirSync(migrations).filter((file) => file.endsWith('.sql')).sort()) {
    source.exec(readFileSync(join(migrations, migration), 'utf8'))
  }
  source.exec('PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0;')
  source.prepare('INSERT INTO Collection (Name,MediaType,MediaFormat,Info) VALUES (?,?,?,?)').run('Preserved collection', 1, 2, 'Personal note remains')
  // Keep the source connection open with committed data in WAL during import.
  const profile = join(directory, 'profile')
  const port = await unusedPort()
  const address = `http://127.0.0.1:${port}`
  let app = launch(profile, port, seedPath)
  t.after(async () => { await stop(app); source.close() })
  await ready(app, address)

  await t.test('imports committed WAL data, serves assets and supports direct collection links', async () => {
    const response = await fetch(address)
    assert.equal(response.status, 200)
    const html = await response.text()
    assert.match(html, /<div id="app"><\/div>/)
    const asset = html.match(/src="([^" ]+\.js)"/)[1]
    assert.equal((await fetch(new URL(asset, address))).status, 200)
    assert.equal((await fetch(`${address}/collection/movies`)).status, 200)
    assert.equal((await fetch(`${address}/api/nonexistent`)).status, 404)
    assert.equal((await fetch(`${address}/assets/nonexistent.js`)).status, 404)
    const items = await (await fetch(`${address}/api/collection`)).json()
    assert.equal(items.length, 1)
    assert.equal(items[0].name, 'Preserved collection')
    assert.equal(items[0].info, 'Personal note remains')
    assert.ok(existsSync(join(profile, 'MyMediaCollection.db')))
  })

  await t.test('rejects requests from other web origins', async () => {
    assert.equal((await fetch(`${address}/api/collection`, { headers: { Origin: 'https://other.invalid' } })).status, 403)
    assert.equal((await fetch(`${address}/api/collection`, { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403)
    assert.equal((await fetch(`${address}/api/collection`, { method: 'POST', headers: { Origin: 'null' } })).status, 403)
  })

  await t.test('a second launch reuses the running instance without changing data', async () => {
    const duplicate = launch(profile, port, seedPath)
    assert.equal((await exit(duplicate)).code, 0, duplicate.output())
    assert.equal((await (await fetch(`${address}/api/collection`)).json()).length, 1)
  })

  await t.test('persists new items across restarts without replacing the existing database', async () => {
    const added = await fetch(`${address}/api/collection`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Saved from Windows app', mediaType: 1, mediaFormat: 1, info: 'Persisted on restart' }) })
    assert.equal(added.status, 201)
    await stop(app)
    source.prepare('INSERT INTO Collection (Name,MediaType,MediaFormat) VALUES (?,?,?)').run('Later source change', 1, 1)
    app = launch(profile, port, join(directory, 'missing-seed.db'))
    await ready(app, address)
    const items = await (await fetch(`${address}/api/collection`)).json()
    assert.deepEqual(items.map((item) => item.name).sort(), ['Preserved collection', 'Saved from Windows app'].sort())
    assert.equal(source.prepare('SELECT COUNT(*) AS count FROM Collection').get().count, 2)
    assert.equal(source.prepare('SELECT COUNT(*) AS count FROM Collection WHERE Name=?').get('Saved from Windows app').count, 0)
  })

  await t.test('backup mode verifies a SQLite snapshot and refuses to overwrite an existing backup', async () => {
    const activeBackupPath = join(directory, 'active-backup.db')
    const activeBackup = launch(profile, port, seedPath, ['--backup-database', activeBackupPath])
    assert.equal((await exit(activeBackup)).code, 0, activeBackup.output())
    const activeSaved = new DatabaseSync(activeBackupPath, { readOnly: true })
    assert.equal(activeSaved.prepare('SELECT COUNT(*) AS count FROM Collection').get().count, 2)
    activeSaved.close()
    const backupPath = join(directory, 'verified-backup.db')
    // Use a separate profile with an existing DB, so backup mode does not start/import the app.
    const backup = launch(seedDirectory, await unusedPort(), seedPath, ['--backup-database', backupPath])
    assert.equal((await exit(backup)).code, 0, backup.output())
    const saved = new DatabaseSync(backupPath, { readOnly: true })
    assert.equal(saved.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
    assert.equal(saved.prepare('SELECT COUNT(*) AS count FROM Collection').get().count, 2)
    saved.close()
    const overwrite = launch(seedDirectory, await unusedPort(), seedPath, ['--backup-database', backupPath])
    assert.notEqual((await exit(overwrite)).code, 0)
    assert.ok(existsSync(backupPath))
  })

  await t.test('missing first-import data never creates an empty working database', async () => {
    const missingProfile = join(directory, 'missing-profile')
    const missing = launch(missingProfile, await unusedPort(), join(directory, 'missing-seed.db'))
    assert.notEqual((await exit(missing)).code, 0)
    assert.equal(existsSync(join(missingProfile, 'MyMediaCollection.db')), false)
  })
})
