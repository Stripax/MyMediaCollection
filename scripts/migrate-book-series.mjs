// Usage: node scripts/migrate-book-series.mjs "C:\path\to\MyMediaCollection.db"
import { DatabaseSync } from 'node:sqlite'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

if (!process.argv[2]) throw Error('Anna päivitettävän tietokannan polku.')
const path = resolve(process.argv[2])
if (!existsSync(path)) throw Error('Tietokantaa ei löytynyt. Uutta tietokantaa ei luoda.')
const db = new DatabaseSync(path)
try {
  const schema = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='LocalCatalogGroups'").get()?.sql ?? ''
  if (/MediaType\s+IN\s*\(\s*1\s*,\s*3\s*,\s*6\s*\)/i.test(schema)) {
    console.log('Kirjasarjapäivitys on jo tehty. Tietokantaa ei muutettu.')
  } else {
    if (!db.prepare('PRAGMA table_info(Collection)').all().some(column => column.name === 'BookJson')) throw Error('Tee ensin kirjapäivitys 027 (migrate-books.mjs).')
    const backupDirectory = resolve(dirname(path), 'backups')
    mkdirSync(backupDirectory, { recursive: true })
    const backup = join(backupDirectory, `before-book-series-${new Date().toISOString().replaceAll(/[:.]/g, '-')}.db`)
    db.prepare('VACUUM INTO ?').run(backup)
    const copy = new DatabaseSync(backup, { readOnly: true })
    try {
      if (copy.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok' || copy.prepare('PRAGMA foreign_key_check').all().length) throw Error('Varmuuskopion eheystarkistus epäonnistui.')
    } finally { copy.close() }
    console.log(`Tarkistettu varmuuskopio: ${backup}`)
    db.exec(readFileSync(new URL('../Backend/MyMediaCollection.API/Data/Migrations/028-add-book-series.sql', import.meta.url), 'utf8'))
    if (db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok' || db.prepare('PRAGMA foreign_key_check').all().length) throw Error('Tietokannan tarkistus epäonnistui päivityksen jälkeen.')
    console.log('Kirjasarjapäivitys tehty ja tietokannan eheys tarkistettu.')
  }
} finally { db.close() }
