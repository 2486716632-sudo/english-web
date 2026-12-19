import { join } from 'node:path'
import { existsSync, mkdirSync } from 'node:fs'
import { change, type Change, type Journal, type Facts } from '@/domain/coach/memory'

// One transactional document per local learner. No connection to the Prisma datasource.
export function journal(owner: string, command?: Change, facts?: Facts, file?: string): Journal {
  const sqlite = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite')
  const directory = join(process.cwd(), '.coach-local')
  const path = file ?? join(directory, 'practice.sqlite')
  if (!command && !existsSync(path)) return { revision: '', rows: [], choices: [] }
  if (!file) mkdirSync(directory, { recursive: true })
  const db = new sqlite.DatabaseSync(path)
  try {
    db.exec('PRAGMA busy_timeout=2000; PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS journals(owner TEXT PRIMARY KEY, data TEXT NOT NULL)')
    db.exec(command ? 'BEGIN IMMEDIATE' : 'BEGIN')
    const record = db.prepare('SELECT data FROM journals WHERE owner=?').get(owner)
    const state: Journal = record ? JSON.parse(String(record.data)) : { revision: '', rows: [], choices: [] }
    if (command) {
      change(state, command, facts)
      db.prepare('INSERT OR REPLACE INTO journals(owner,data) VALUES (?,?)').run(owner, JSON.stringify(state))
    }
    db.exec('COMMIT')
    return state
  } finally {
    db.close()
  }
}
