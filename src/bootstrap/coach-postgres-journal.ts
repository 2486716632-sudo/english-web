import type { Pool } from 'pg'
import { change, type Change, type Facts, type Journal } from '@/domain/coach/memory'

const empty = (): Journal => ({ revision: '', rows: [], choices: [] })

// The caller supplies an already verified connection scoped to the intended schema.
export async function postgresJournal(pool: Pool, owner: string, command?: Change, facts?: Facts): Promise<Journal> {
  const client = await pool.connect()
  let discardConnection = false
  try {
    if (command) {
      await client.query('BEGIN')
      await client.query(
        `INSERT INTO "CoachJournal" ("owner", "revision", "rows", "choices")
         VALUES ($1, '', '[]', '[]') ON CONFLICT ("owner") DO NOTHING`, [owner],
      )
    }
    const query = 'SELECT "revision", "rows", "choices" FROM "CoachJournal" WHERE "owner" = $1'
    const result = await client.query<Journal>(command ? query + ' FOR UPDATE' : query, [owner])
    const state = result.rows[0] ?? empty()
    if (command) {
      change(state, command, facts)
      await client.query(
        'UPDATE "CoachJournal" SET "revision" = $2, "rows" = $3, "choices" = $4 WHERE "owner" = $1',
        [owner, state.revision, JSON.stringify(state.rows), JSON.stringify(state.choices)],
      )
      await client.query('COMMIT')
    }
    return state
  } catch (error) {
    if (command) {
      try { await client.query('ROLLBACK') } catch { discardConnection = true }
    }
    throw error
  } finally {
    client.release(discardConnection)
  }
}
