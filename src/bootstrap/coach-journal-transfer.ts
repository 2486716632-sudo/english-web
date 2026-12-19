import { closeSync, openSync, unlinkSync } from 'node:fs'
import type { Pool } from 'pg'
import { review, type Facts, type Journal, type Choice } from '@/domain/coach/memory'
import { outcomes } from '@/domain/coach/assessment'
import { SEED_SCENARIOS } from '@/domain/coach/scenarios'

type Entry = { owner: string; state: Journal }
const countFields = ['total', 'available', 'opened', 'selected', 'sentences', 'automatic', 'compact', 'empty', 'failures'] as const
const allowedIncidents = ['Voice unavailable', 'No speech', 'Incomplete transcription', 'Voice interrupted',
  'Reply failed', 'Connection interrupted', 'Feedback unavailable', 'Reply limit reached']

function validate(row: Facts) {
  const scene = SEED_SCENARIOS.find(item => item.id === row.scene && item.rubric)
  const counts = Object.fromEntries(countFields.map(key => {
    if (!Number.isSafeInteger(row[key]) || row[key] < 0 || row[key] > 21) throw Error('Invalid count')
    return [key, row[key]]
  })) as Pick<Facts, typeof countFields[number]>
  if (!scene || !uuid(row.id) || !Number.isSafeInteger(row.at) || row.at <= 0 ||
      !/^v[0-9]+\/assessment-[0-9]+$/.test(row.version) || !/^(?:agent|workflow)-v[0-9]+$/.test(row.strategy) ||
      !['intermediate', 'intermediate+1'].includes(row.level) || !Object.hasOwn(outcomes, row.outcome) ||
      !Array.isArray(row.goals) || row.goals.length !== scene.goals.length || row.goals.some(value => typeof value !== 'boolean') ||
      typeof row.interrupted !== 'boolean' || !Array.isArray(row.incidents) ||
      row.incidents.some(item => !allowedIncidents.includes(item)) ||
      row.sentences > row.selected || row.selected > row.opened || row.opened > row.available || row.available > row.total) {
    throw Error('Invalid Coach summary')
  }
  return { id: row.id, scene: row.scene, at: row.at, version: row.version, strategy: row.strategy,
    level: row.level, outcome: row.outcome, goals: row.goals, ...counts, interrupted: row.interrupted, incidents: row.incidents }
}

function uuid(value: string) {
  return typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value)
}

function checked(owner: string, state: Journal): Entry {
  if (typeof owner !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(owner) ||
      (state.revision !== '' && !uuid(state.revision)) || !Array.isArray(state.rows) || !Array.isArray(state.choices)) {
    throw Error('Invalid Coach journal')
  }
  const rows = state.rows.map(row => ({ ...validate(row), ...review(row) }))
  if (new Set(rows.map(row => row.id)).size !== rows.length) throw Error('Duplicate summary ID')
  if (new Set(state.choices.map(choice => choice.scene)).size !== state.choices.length) throw Error('Duplicate choice')
  const choices: Choice[] = state.choices.map(choice => {
    if (!Array.isArray(choice.ids) || choice.ids.length < 3 || choice.ids.length > 5 ||
        new Set(choice.ids).size !== choice.ids.length || choice.ids.some(id => !rows.some(row => row.id === id && row.scene === choice.scene)) ||
        typeof choice.accepted !== 'boolean' || !['challenge', 'briefing', 'repeat'].includes(choice.adjustment)) throw Error('Invalid Coach choice')
    return { scene: choice.scene, ids: choice.ids, accepted: choice.accepted, adjustment: choice.adjustment }
  })
  return { owner, state: { revision: state.revision, rows, choices } }
}

export async function importCoachSqlite(file: string, pool: Pool) {
  const sqlite = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite')
  const db = new sqlite.DatabaseSync(file, { readOnly: true })
  let entries: Entry[]
  try {
    entries = db.prepare('SELECT owner, data FROM journals ORDER BY owner').all()
      .map(row => checked(String(row.owner), JSON.parse(String(row.data))))
  } finally {
    db.close()
  }
  const client = await pool.connect()
  let discard = false
  let inserted = 0
  try {
    await client.query('BEGIN')
    for (const { owner, state } of entries) {
      const args = [owner, state.revision, JSON.stringify(state.rows), JSON.stringify(state.choices)]
      const added = await client.query(
        'INSERT INTO "CoachJournal" VALUES ($1, $2, $3, $4) ON CONFLICT ("owner") DO NOTHING RETURNING "owner"', args)
      if (added.rowCount) inserted++
      else {
        const result = await client.query<{ same: boolean }>(
          'SELECT ("revision" = $2 AND "rows" = $3::jsonb AND "choices" = $4::jsonb) AS same FROM "CoachJournal" WHERE "owner" = $1 FOR UPDATE', args)
        if (!result.rows[0]?.same) throw Error('Coach import conflict. PostgreSQL already has a different journal.')
      }
    }
    await client.query('COMMIT')
    return { inserted, unchanged: entries.length - inserted }
  } catch (error) {
    try { await client.query('ROLLBACK') } catch { discard = true }
    throw error
  } finally {
    client.release(discard)
  }
}

// Write a separate rollback file so the original SQLite source remains available.
export async function exportCoachSqlite(pool: Pool, file: string) {
  const result = await pool.query<Journal & { owner: string }>('SELECT * FROM "CoachJournal" ORDER BY "owner"')
  const entries = result.rows.map(row => checked(row.owner, row))
  closeSync(openSync(file, 'wx', 0o600))
  try {
    const sqlite = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite')
    const db = new sqlite.DatabaseSync(file)
    try {
      db.exec('BEGIN; CREATE TABLE journals(owner TEXT PRIMARY KEY, data TEXT NOT NULL)')
      const insert = db.prepare('INSERT INTO journals(owner, data) VALUES (?, ?)')
      for (const { owner, state } of entries) insert.run(owner, JSON.stringify(state))
      db.exec('COMMIT')
    } finally {
      db.close()
    }
  } catch (error) {
    unlinkSync(file)
    throw error
  }
  return entries.length
}
