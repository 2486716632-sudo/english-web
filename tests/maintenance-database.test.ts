import fs from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { requireMaintenanceDatabaseUrl } from '../scripts/maintenance-database.cjs'
import prismaConfig from '../prisma.config'
import { saveScene } from '../src/features/listening/lib/listening'

// The Prisma maintenance config normally loads .env. These tests only use synthetic values.
vi.mock('dotenv/config', () => ({}))
vi.mock('@/lib/prisma', () => {
  throw new Error('Maintenance must not import the application database client')
})
vi.mock('node-edge-tts', () => ({
  EdgeTTS: class {
    async ttsPromise() {}
  },
}))

const isolatedUrl = 'postgresql://runner:example-password@isolated.example.invalid/wp1?sslmode=require'
const isolatedTarget = 'isolated.example.invalid:5432/wp1'
const learningUrl = 'postgresql://learner:example-password@learning.example.invalid/english'
const isolatedEnv = {
  MAINTENANCE_DATABASE_URL: isolatedUrl,
  MAINTENANCE_DATABASE_TARGET: isolatedTarget,
  DATABASE_URL: learningUrl,
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
  vi.restoreAllMocks()
})

it('writes the listening scene and audio metadata through the supplied maintenance client', async () => {
  const mkdir = vi.spyOn(fs, 'mkdirSync').mockReturnValue(undefined)
  const create = vi.fn().mockResolvedValue({
    id: 'scene-test',
    lines: [{ id: 'line-test', lineOrder: 0, speaker: 'A', english: 'Hello.' }],
  })
  const update = vi.fn().mockResolvedValue({})
  const client = { listeningScene: { create }, listeningLine: { update } }

  await expect(saveScene('sub-test', 'category-test', {
    title: 'Offline test',
    lines: [{ speaker: 'A', english: 'Hello.', chinese: '你好。' }],
  }, 'intermediate', undefined, client)).resolves.toEqual({ id: 'scene-test' })
  expect(mkdir).toHaveBeenCalledOnce()
  expect(create).toHaveBeenCalledOnce()
  expect(update).toHaveBeenCalledWith({
    where: { id: 'line-test' },
    data: { audioUrl: '/listening/scene-test/line-0.mp3' },
  })
})

describe('maintenance database target', () => {
  it('returns the checked connection URL and normalizes wrapping quotes', () => {
    expect(requireMaintenanceDatabaseUrl({
      ...isolatedEnv, MAINTENANCE_DATABASE_URL: `"${isolatedUrl}"`,
    })).toBe(isolatedUrl)
  })

  it.each([{}, { MAINTENANCE_DATABASE_URL: isolatedUrl }, { MAINTENANCE_DATABASE_TARGET: isolatedTarget }])(
    'requires both maintenance settings even when DATABASE_URL exists (%o)',
    (partialEnv) => {
      expect(() => requireMaintenanceDatabaseUrl({ DATABASE_URL: learningUrl, ...partialEnv }))
        .toThrow('set MAINTENANCE_DATABASE_URL and MAINTENANCE_DATABASE_TARGET')
    },
  )

  it.each([
    'other.example.invalid:5432/wp1',
    'isolated.example.invalid:5433/wp1',
    'isolated.example.invalid:5432/other',
  ])('blocks a target mismatch without exposing the connection string (%s)', (target) => {
    const run = () => requireMaintenanceDatabaseUrl({ ...isolatedEnv, MAINTENANCE_DATABASE_TARGET: target })
    expect(run).toThrow(/^Database maintenance blocked: MAINTENANCE_DATABASE_URL does not match MAINTENANCE_DATABASE_TARGET \(host:port\/database\)\.$/)
  })

  it.each([
    'file:dev.db',
    'postgresql://runner:example-password@isolated.example.invalid',
    `${isolatedUrl}&host=learning.example.invalid`,
    `${isolatedUrl}&dbname=english`,
    `${isolatedUrl}&sslmode=disable`,
  ])('rejects unsupported or ambiguous connection strings (%s)', (url) => {
    expect(() => requireMaintenanceDatabaseUrl({ ...isolatedEnv, MAINTENANCE_DATABASE_URL: url }))
      .toThrow(/^Database maintenance blocked: MAINTENANCE_DATABASE_URL is invalid or uses unsupported connection options\.$/)
  })

  it('blocks the same learning database through different credentials, schema and Neon endpoint variants', () => {
    expect(() => requireMaintenanceDatabaseUrl({
      MAINTENANCE_DATABASE_URL: 'postgresql://runner@ep-test.example.neon.tech:5432/english?schema=other',
      MAINTENANCE_DATABASE_TARGET: 'ep-test.example.neon.tech:5432/english',
      DATABASE_URL: 'postgres://learner@EP-TEST-POOLER.example.neon.tech/english?sslmode=require',
    })).toThrow('the maintenance target matches the DATABASE_URL target')
  })

  it('blocks the same learning database through localhost and loopback addresses', () => {
    expect(() => requireMaintenanceDatabaseUrl({
      MAINTENANCE_DATABASE_URL: 'postgresql://runner@127.0.0.1:5433/english',
      MAINTENANCE_DATABASE_TARGET: '127.0.0.1:5433/english',
      DATABASE_URL: 'postgres://learner@[::1]:5433/english',
    })).toThrow('the maintenance target matches the DATABASE_URL target')
  })

  it('blocks a maintenance write when the configured learning target cannot be compared', () => {
    expect(() => requireMaintenanceDatabaseUrl({ ...isolatedEnv, DATABASE_URL: 'file:dev.db' }))
      .toThrow('cannot identify the DATABASE_URL target')
  })
})

describe('Prisma command configuration', () => {
  it('does not provide a default datasource and retains the guarded seed entry', () => {
    expect(prismaConfig.datasource).toBeUndefined()
    expect(prismaConfig.migrations?.seed).toBe('tsx prisma/seed.ts')
  })

  it('refuses to load the migration config without a maintenance target', async () => {
    vi.stubEnv('DATABASE_URL', learningUrl)
    vi.stubEnv('MAINTENANCE_DATABASE_URL', undefined)
    vi.stubEnv('MAINTENANCE_DATABASE_TARGET', undefined)
    await expect(import('../prisma.maintenance.config')).rejects.toThrow('Database maintenance blocked')
  })

  it('gives Prisma the checked maintenance URL when configuration matches', async () => {
    for (const [name, value] of Object.entries(isolatedEnv)) vi.stubEnv(name, value)
    const { default: config } = await import('../prisma.maintenance.config')
    expect(config.datasource?.url).toBe(isolatedUrl)
    expect(config.schema).toBe(prismaConfig.schema)
    expect(config.migrations?.path).toBe(prismaConfig.migrations?.path)
  })
})
