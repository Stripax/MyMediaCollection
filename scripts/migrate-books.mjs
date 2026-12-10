// Explicit migration for either a development or published Windows collection.
// Usage: node scripts/migrate-books.mjs "C:\path\to\MyMediaCollection.db"
import { DatabaseSync } from 'node:sqlite'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

if (!process.argv[2]) throw Error('Anna päivitettävän tietokannan polku.')
const path = resolve(process.argv[2])
if (!existsSync(path)) throw Error('Tietokantaa ei löytynyt. Uutta tietokantaa ei luoda.')
const db = new DatabaseSync(path)
try {
  if (db.prepare('PRAGMA table_info(Collection)').all().some(column => column.name === 'BookJson')) {
    console.log('Kirjapäivitys on jo tehty. Tietokantaa ei muutettu.')
    process.exitCode = 0
  } else {
    if (!db.prepare('PRAGMA table_info(Collection)').all().some(column => column.name === 'MusicJson')) throw Error('Tee ensin musiikkipäivitys 026 (migrate-music.mjs).')
    const backupDirectory = resolve(dirname(path), 'backups')
    mkdirSync(backupDirectory, { recursive: true })
    const backup = join(backupDirectory, `before-books-${new Date().toISOString().replaceAll(/[:.]/g, '-')}.db`)
    // VACUUM INTO makes a consistent SQLite snapshot, including committed WAL data.
    // SQLite refuses to overwrite a non-empty existing destination.
    db.prepare('VACUUM INTO ?').run(backup)
    const copy = new DatabaseSync(backup, { readOnly: true })
    try {
      if (copy.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw Error('Varmuuskopion eheystarkistus epäonnistui.')
      if (copy.prepare('PRAGMA foreign_key_check').all().length) throw Error('Varmuuskopion viiteavaimissa on virheitä.')
    } finally { copy.close() }
    console.log(`Tarkistettu varmuuskopio: ${backup}`)
    db.exec(readFileSync(new URL('../Backend/MyMediaCollection.API/Data/Migrations/027-add-books.sql', import.meta.url), 'utf8'))
    if (db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok' || db.prepare('PRAGMA foreign_key_check').all().length)
      throw Error('Tietokannan tarkistus epäonnistui päivityksen jälkeen.')
    console.log('Kirjapäivitys tehty ja tietokannan eheys tarkistettu.')
  }
} finally { db.close() }
