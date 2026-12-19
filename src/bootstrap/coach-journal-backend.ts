import { isIsolatedHost } from './coach-isolated-host'
import { Pool } from 'pg'
import { requireMaintenanceDatabaseUrl } from '../../scripts/maintenance-database.cjs'
import { journal } from './coach-journal'
import { postgresJournal } from './coach-postgres-journal'
import type { Change, Facts } from '@/domain/coach/memory'

export function isolatedCoachConnection(env: Record<string, string | undefined> = process.env) {
  const connection = new URL(requireMaintenanceDatabaseUrl(env))
  const schema = connection.searchParams.get('schema')
  if (!isIsolatedHost(connection.hostname) ||
      connection.pathname !== '/english_wp1' || (connection.port || '5432') !== '5432' ||
      !env.DATABASE_URL || !schema || !/^wp2d_[a-f0-9]{16}$/.test(schema) ||
      [...connection.searchParams.keys()].some(key => !['schema', 'sslmode', 'channel_binding'].includes(key))) {
    throw Error('Coach PostgreSQL requires the verified isolation target and a rehearsal schema.')
  }
  connection.searchParams.delete('schema')
  connection.searchParams.set('sslmode', 'verify-full')
  return { connectionString: connection.href, options: '-c search_path=' + schema, connectionTimeoutMillis: 35_000 }
}

let pool: Pool | undefined
export async function coachJournal(owner: string, command?: Change, facts?: Facts) {
  switch (process.env.COACH_JOURNAL_BACKEND ?? 'sqlite') {
    case 'sqlite': return journal(owner, command, facts, process.env.COACH_JOURNAL_SQLITE_FILE)
    case 'postgres': {
      pool ??= new Pool(isolatedCoachConnection())
      return postgresJournal(pool, owner, command, facts)
    }
    default: throw Error('Unsupported Coach journal backend.')
  }
}

export async function closeCoachJournalPool() {
  const previous = pool
  pool = undefined
  await previous?.end()
}
