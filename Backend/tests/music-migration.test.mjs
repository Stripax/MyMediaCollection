import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

test('music migration helper verifies a WAL-safe backup, preserves data and is idempotent', () => {
  const artifacts = resolve('artifacts/music-migration-tests')
  mkdirSync(artifacts, { recursive: true })
  const directory = mkdtempSync(join(artifacts, 'run-'))
  const path = join(directory, 'test.db')
  const db = new DatabaseSync(path)
  db.exec('PRAGMA journal_mode=WAL; CREATE TABLE Collection (Id INTEGER PRIMARY KEY, Name TEXT NOT NULL, MediaType INTEGER NOT NULL, MediaFormat INTEGER, Info TEXT);')
  const migrations = fileURLToPath(new URL('../MyMediaCollection.API/Data/Migrations/', import.meta.url))
  for (const migration of readdirSync(migrations).filter(file => file.endsWith('.sql') && !file.startsWith('026')).sort())
    db.exec(readFileSync(join(migrations, migration), 'utf8'))
  db.exec("INSERT INTO Collection(Name,MediaType,MediaFormat,Info) VALUES('Existing album',1,2,'Keep notes'); INSERT INTO Wishlist(Name,MediaType,MediaFormat,CreatedAt) VALUES('Existing wish',2,1,'2026-01-01');")
  const before = db.prepare('SELECT * FROM Collection').all()
  const wishes = db.prepare('SELECT * FROM Wishlist').all()
  const helper = fileURLToPath(new URL('../../scripts/migrate-music.mjs', import.meta.url))
  const run = target => spawnSync(process.execPath, [helper, target], { encoding: 'utf8', windowsHide: true })
  try {
    let result = run(path)
    assert.equal(result.status, 0, result.stderr)
    const backups = readdirSync(join(directory, 'backups'))
    assert.equal(backups.length, 1)
    const backup = new DatabaseSync(join(directory, 'backups', backups[0]), { readOnly: true })
    try {
      assert.deepEqual(backup.prepare('SELECT * FROM Collection').all(), before)
      assert.deepEqual(backup.prepare('SELECT * FROM Wishlist').all(), wishes)
      assert.equal(backup.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
    } finally { backup.close() }
    assert.deepEqual(db.prepare('SELECT * FROM Wishlist').all(), wishes)
    assert.deepEqual(db.prepare('SELECT * FROM Collection').all().map(row => ({ ...row })), before.map(row => ({ ...row, MusicJson: null })))
    result = run(path)
    assert.equal(result.status, 0, result.stderr)
    assert.equal(readdirSync(join(directory, 'backups')).length, 1)
    const missing = join(directory, 'missing.db')
    assert.notEqual(run(missing).status, 0)
    assert.equal(existsSync(missing), false)
  } finally { db.close() }
})
