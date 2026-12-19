import { isIsolatedHost } from '../src/bootstrap/coach-isolated-host'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { NextRequest } from 'next/server'
import { GET, PATCH } from '../src/app/api/coach/route'
import { journal } from '../src/bootstrap/coach-journal'
import { closeCoachJournalPool } from '../src/bootstrap/coach-journal-backend'
import { importCoachSqlite, exportCoachSqlite } from '../src/bootstrap/coach-journal-transfer'
import { DEFAULT_USER_ID } from '../src/bootstrap/identity'
import { parseEnv } from 'node:util'
import { Pool } from 'pg'
import { postgresJournal } from '../src/bootstrap/coach-postgres-journal'
import { trend, type Change, type Facts, type Review } from '../src/domain/coach/memory'
import { requireMaintenanceDatabaseUrl } from './maintenance-database.cjs'

const id = '20261217000001_add_coach_journal'
const schema = 'wp2d_' + randomBytes(8).toString('hex')
const learning = parseEnv(readFileSync('.env', 'utf8')).DATABASE_URL
const isolated = parseEnv(readFileSync('.env.wp1.local', 'utf8'))
assert(learning, 'Learning database target is required for comparison.')
const credentials = { ...isolated, DATABASE_URL: learning }
const url = new URL(requireMaintenanceDatabaseUrl(credentials))
assert(isIsolatedHost(url.hostname))
assert.equal(url.pathname, '/english_wp1')
assert.equal(url.port || '5432', '5432')
assert.equal(url.searchParams.get('sslmode'), 'require')
assert(!url.searchParams.has('schema'))

const migrationUrl = new URL(url.href)
migrationUrl.searchParams.set('schema', schema)
const migrationEnvironment = {
  ...process.env, DATABASE_URL: learning, MAINTENANCE_DATABASE_URL: migrationUrl.href,
  MAINTENANCE_DATABASE_TARGET: isolated.MAINTENANCE_DATABASE_TARGET,
}
assert.equal(requireMaintenanceDatabaseUrl(migrationEnvironment), migrationUrl.href)
const driverUrl = new URL(url.href)
driverUrl.searchParams.set('sslmode', 'verify-full')
const pool = new Pool({ connectionString: driverUrl.href, options: '-c search_path=' + schema,
  ssl: { rejectUnauthorized: true }, connectionTimeoutMillis: 35_000 })

function prisma(...args: string[]) {
  const result = spawnSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', ...args,
    '--config', 'prisma.maintenance.config.ts'], { env: migrationEnvironment, encoding: 'utf8', timeout: 90_000 })
  const safeOutput = (result.stdout + result.stderr).replace(/postgres(?:ql)?:\/\/[^\s"']+/g, '[connection hidden]')
  console.log(safeOutput.trim())
  if (result.error || result.status !== 0) throw Error('Prisma migration command failed: ' + args.join(' '))
}

const review: Review = { self: 'achieved', background: 'Experienced', familiarity: 'Practiced before', obstacle: 'None' }
const scene = 'restaurant-standoff'
const owner = 'rehearsal-a'
const other = 'rehearsal-b'
const app = (who: string) => postgresJournal(pool, who)
const edit = (action: Change['action'], revision: string, id: string, facts?: Facts) =>
  postgresJournal(pool, owner, { action, revision, id, review }, facts)
function sample(id: string, at: number): Facts {
  return {
    id, at, scene, level: 'intermediate', strategy: 'workflow-v1', version: 'v1',
    outcome: 'achieved', goals: [true, true, true], total: 4, available: 3, selected: 0, opened: 0,
    sentences: 0, automatic: 0, compact: 0, empty: 0, failures: 0, interrupted: false, incidents: [],
  }
}

async function tableNames() {
  const result = await pool.query('SELECT tablename FROM pg_tables WHERE schemaname = $1 ORDER BY tablename', [schema])
  return result.rows.map(row => row.tablename)
}

async function transferAndSwitch() {
  const folder = mkdtempSync(join(tmpdir(), 'wp2d-coach-'))
  const source = join(folder, 'source.sqlite')
  const restored = join(folder, 'restored.sqlite')
  let local = journal(DEFAULT_USER_ID, undefined, undefined, source)
  for (let i = 1; i <= 3; i++) {
    const row = { ...sample(crypto.randomUUID(), i), version: 'v1/assessment-1', strategy: 'workflow-v1' }
    local = journal(DEFAULT_USER_ID, { action: 'save', id: row.id, review, revision: local.revision }, row, source)
  }
  local = journal(DEFAULT_USER_ID, { action: 'accept', id: scene, review, revision: local.revision }, undefined, source)
  const otherRow = { ...sample(crypto.randomUUID(), 4), version: 'v1/assessment-1', strategy: 'workflow-v1' }
  const otherLocal = journal('sqlite-learner-b', { action: 'save', id: otherRow.id, review, revision: '' }, otherRow, source)
  assert.deepEqual(await importCoachSqlite(source, pool), { inserted: 2, unchanged: 0 })
  assert.deepEqual(await importCoachSqlite(source, pool), { inserted: 0, unchanged: 2 })
  assert.deepEqual(await app(DEFAULT_USER_ID), local)
  assert.deepEqual(await app('sqlite-learner-b'), otherLocal)

  // API calls exercise the same entrypoints that the Coach page uses.
  const keys = ['COACH_JOURNAL_BACKEND', 'COACH_JOURNAL_SQLITE_FILE', 'DATABASE_URL', 'MAINTENANCE_DATABASE_URL', 'MAINTENANCE_DATABASE_TARGET'] as const
  const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]))
  const url = 'http://localhost/api/coach'
  async function get() {
    const response = await GET(new NextRequest(url))
    assert.equal(response.status, 200)
    return response.json()
  }
  try {
    Object.assign(process.env, {
      COACH_JOURNAL_BACKEND: 'sqlite', COACH_JOURNAL_SQLITE_FILE: source,
      DATABASE_URL: learning, MAINTENANCE_DATABASE_URL: migrationUrl.href,
      MAINTENANCE_DATABASE_TARGET: isolated.MAINTENANCE_DATABASE_TARGET,
    })
    assert.deepEqual(await get(), local)
    process.env.COACH_JOURNAL_BACKEND = 'postgres'
    assert.deepEqual(await get(), local)
    const response = await PATCH(new NextRequest(url, { method: 'PATCH', body: JSON.stringify({
      action: 'undo', id: scene, revision: local.revision,
    }) }))
    assert.equal(response.status, 200)
    const updated = await response.json()
    assert.equal(updated.choices[0].accepted, false)

    // The write made after cutover must survive rollback. Never overwrite the source snapshot.
    assert.equal(await exportCoachSqlite(pool, restored), 2)
    await assert.rejects(() => exportCoachSqlite(pool, restored), { code: 'EEXIST' })
    await closeCoachJournalPool()
    process.env.COACH_JOURNAL_BACKEND = 'sqlite'
    process.env.COACH_JOURNAL_SQLITE_FILE = restored
    assert.deepEqual(await get(), updated)
    assert.deepEqual(journal('sqlite-learner-b', undefined, undefined, restored), otherLocal)
    assert.deepEqual(journal(DEFAULT_USER_ID, undefined, undefined, source), local)

    // A later repeat from an older SQLite file must roll back the whole batch.
    const newRow = { ...otherRow, id: crypto.randomUUID() }
    journal('aa-rollback-probe', { action: 'save', id: newRow.id, review, revision: '' }, newRow, source)
    await assert.rejects(() => importCoachSqlite(source, pool), /import conflict/)
    assert.deepEqual(await app('aa-rollback-probe'), { revision: '', rows: [], choices: [] })
    assert.deepEqual(await app(DEFAULT_USER_ID), updated)
    console.log('PASS: SQLite import, exact repeat, atomic conflict, Coach API backend switch and rollback preserving post-switch changes.')
  } finally {
    await closeCoachJournalPool()
    rmSync(source, { force: true })
    rmSync(restored, { force: true })
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key]
      else process.env[key] = previous[key]
    }
  }
}

let deploymentStarted = false
async function main() {
  const identityClient = await pool.connect()
  try {
    const stream = (identityClient as unknown as { connection: { stream: { encrypted?: boolean; authorized?: boolean } } }).connection.stream
    assert(stream.encrypted && stream.authorized, 'Client TLS certificate verification failed.')
    const target = await identityClient.query('SELECT current_database() AS db, current_schema() AS namespace')
    assert.deepEqual(target.rows[0], { db: 'english_wp1', namespace: null })
  } finally {
    identityClient.release()
  }
  console.log('Verified TLS and isolated schema name:', schema)
  assert.deepEqual(await tableNames(), [])
  deploymentStarted = true
  prisma('deploy')
  const tables = await tableNames()
  assert(tables.includes('CoachJournal'))
  const namespace = await pool.query('SELECT current_schema() AS namespace')
  assert.equal(namespace.rows[0].namespace, schema)
  const marker = await pool.query('SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL')
  assert.equal(marker.rows.length, 5)
  assert(marker.rows.some(row => row.migration_name === id))

  await pool.query(`INSERT INTO "User" ("id", "updatedAt") VALUES ('rehearsal-existing-user', CURRENT_TIMESTAMP)`)
  const userBefore = (await pool.query('SELECT * FROM "User"')).rows
  let state = await app(owner)
  for (const number of [1, 2, 3]) {
    state = await edit('save', state.revision, String(number), sample(String(number), number))
  }
  assert.equal(trend(state, scene).suggestion, 'challenge')
  const accepted = await edit('accept', state.revision, scene)
  assert.equal(accepted.choices[0]?.accepted, true)
  await assert.rejects(() => edit('undo', state.revision, scene), /Stale journal/)
  const undone = await edit('undo', accepted.revision, scene)
  assert.equal(undone.choices[0]?.accepted, false)
  assert.deepEqual((await app(other)).rows, [])
  await assert.rejects(() => postgresJournal(pool, other, { action: 'delete', revision: '', id: '3', review }), /Unknown practice/)
  assert.deepEqual(await app(owner), undone)

  const firstConnection = await pool.connect()
  try {
    const secondConnection = await pool.connect()
    try {
      const scope = await secondConnection.query('SELECT current_schema() AS namespace')
      assert.equal(scope.rows[0].namespace, schema)
    } finally {
      secondConnection.release()
    }
  } finally {
    firstConnection.release()
  }
  const races = await Promise.allSettled([
    edit('delete', undone.revision, '1'), edit('delete', undone.revision, '2'),
  ])
  console.log('Concurrent outcomes:', races.map(item => item.status === 'fulfilled' ? 'committed' : String(item.reason)))
  assert.equal(races.filter(item => item.status === 'fulfilled').length, 1, 'Expected exactly one commit')
  assert.equal(races.filter(item => item.status === 'rejected' && /Stale journal/.test(String(item.reason))).length, 1)
  const saved = await app(owner)
  assert.equal(saved.rows.length, 2)
  assert.equal(trend(saved, scene).suggestion, undefined)
  await assert.rejects(() => pool.query(`UPDATE "CoachJournal" SET "rows" = '{}' WHERE "owner" = $1`, [owner]), { code: '23514' })
  console.log('Verified ownership, stale writes, concurrent writes, deletion, and database constraints.')

  const rollback = readFileSync('prisma/migration-history/' + id + '.down.sql', 'utf8')
  const backup = await pool.query('SELECT * FROM "CoachJournal"')
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query(rollback)
    assert.equal((await client.query('SELECT to_regclass($1) AS coach', ['"CoachJournal"'])).rows[0].coach, null)
    await client.query('ROLLBACK')
    assert.deepEqual((await client.query('SELECT * FROM "CoachJournal"')).rows, backup.rows)
    await client.query('BEGIN')
    await client.query(rollback)
    await client.query('COMMIT')
  } finally {
    await client.query('ROLLBACK')
    client.release()
  }

  assert.deepEqual(await tableNames(), tables.filter(name => name !== 'CoachJournal'))
  assert.deepEqual((await pool.query('SELECT * FROM "User"')).rows, userBefore)
  await assert.rejects(() => app(owner), { code: '42P01' })
  console.log('Verified transactional abort and committed Coach-only rollback.')

  // Reapply identical SQL in the scratch schema. The Prisma ledger already records its original deployment.
  await pool.query(readFileSync('prisma/migrations/' + id + '/migration.sql', 'utf8'))
  for (const row of backup.rows) {
    await pool.query('INSERT INTO "CoachJournal" VALUES ($1, $2, $3, $4)',
      [row.owner, row.revision, JSON.stringify(row.rows), JSON.stringify(row.choices)])
  }
  assert.deepEqual(await app(owner), saved)
  assert.deepEqual(await tableNames(), tables)
  assert.deepEqual((await pool.query('SELECT * FROM "User"')).rows, userBefore)
  await pool.query('DELETE FROM "CoachJournal" WHERE "owner" = $1', [owner])
  await transferAndSwitch()
  prisma('status')
  prisma('diff', '--from-config-datasource', '--to-schema', 'prisma/schema.prisma', '--exit-code')
  console.log('PASS: reapply, restore, preexisting data, migration status and zero Prisma schema diff.')
}

main().catch(error => {
  console.error(String(error.stack ?? error.message).replace(/postgres(?:ql)?:\/\/[^\s"']+/g, '[connection hidden]'))
  process.exitCode = 1
}).finally(async () => {
  try {
    assert.match(schema, /^wp2d_[a-f0-9]{16}$/)
    if (!deploymentStarted) return
    await pool.query('DROP SCHEMA IF EXISTS "' + schema + '" CASCADE')
    console.log('Removed scratch schema:', schema)
  } finally {
    await pool.end()
  }
}).catch(() => { console.error('Scratch schema cleanup could not be confirmed.'); process.exitCode = 1 })
