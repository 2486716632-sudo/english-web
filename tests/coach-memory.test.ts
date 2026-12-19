import * as isolatedHost from '../src/bootstrap/coach-isolated-host'
import { rehearsal, topicBrief } from '../src/domain/coach/rehearsal'
import { afterEach, expect, it, vi, onTestFinished } from 'vitest'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { NextRequest } from 'next/server'
import { isolatedCoachConnection } from '../src/bootstrap/coach-journal-backend'
import { journal } from '../src/bootstrap/coach-journal'
import { trend, type Change, type Facts, type Review } from '../src/domain/coach/memory'
import { SEED_SCENARIOS } from '../src/domain/coach/scenarios'
import { POST, DELETE, GET, PATCH } from '../src/app/api/coach/route'

const scene = 'restaurant-standoff'
const review: Review = { self: 'achieved', background: 'Experienced', familiarity: 'Practiced before', obstacle: 'None' }
const folders: string[] = []
function isolated() {
  const folder = mkdtempSync(join(tmpdir(), 'coach-test-'))
  folders.push(folder)
  return folder
}
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true })
})

function fixture() {
  const file = join(isolated(), 'practice.sqlite')
  const read = (owner = 'a') => journal(owner, undefined, undefined, file)
  function update(action: Change['action'], id = scene, fields: Review = review, overrides: Partial<Facts> = {}) {
    const facts: Facts = { scene, id, at: Date.now(), version: 'v1', strategy: 'workflow', level: 'intermediate',
      outcome: 'achieved', goals: [true, true, true], total: 4, available: 3, opened: 0, selected: 0, sentences: 0,
      automatic: 0, empty: 0, compact: 0, failures: 0, interrupted: false, incidents: [], ...overrides }
    return journal('a', { action, id, review: fields, revision: read().revision }, facts, file)
  }
  return { read, update, file }
}

it('persists only approved fields, rejects stale writes and isolates users across reopen', () => {
  const { read, update, file } = fixture()
  const state = update('save', 'one', { ...review, text: 'PRIVATE_MARKER' } as Review)
  expect(read()).toEqual(state)
  expect(readFileSync(file).includes('PRIVATE_MARKER')).toBe(false)
  expect(update('save', 'one')).toEqual(state)
  expect(read('b').rows).toEqual([])
  expect(() => journal('b', { action: 'delete', revision: '', id: 'one', review }, undefined, file)).toThrow()
  expect(() => journal('a', { action: 'clear', revision: '', id: '', review }, undefined, file)).toThrow()
  expect(() => update('edit', 'one', { ...review, obstacle: 'PRIVATE_MARKER' })).toThrow()
  expect(read()).toEqual(state)
})

it('links a one-step suggestion to summaries, allows undo and invalidates on correction and deletion', () => {
  const { read, update } = fixture()
  for (const id of ['a', 'b']) expect(trend(update('save', id), scene).suggestion).toBeUndefined()
  expect(trend(update('save', 'c'), scene)).toMatchObject({ suggestion: 'challenge', ids: ['c', 'b', 'a'] })
  expect(update('accept').choices[0].accepted).toBe(true)
  expect(trend(update('undo'), scene).suggestion).toBeUndefined()
  expect(() => update('accept')).toThrow()
  update('save', 'd')
  update('decline')
  expect(trend(read(), scene).suggestion).toBeUndefined()
  update('save', 'e')
  update('accept')
  expect(update('edit', 'e', { ...review, self: 'partial' }).choices).toHaveLength(0)
  expect(trend(read(), scene).suggestion).toBeUndefined()
  expect(trend(update('delete', 'e'), scene).ids).toEqual(['d', 'c', 'b', 'a'])
  expect(update('clear').rows).toHaveLength(0)
})

it.each([{ failures: 1 }, { interrupted: true }, { version: 'v2' }, { level: 'advanced' }, { strategy: 'agent' },
  { available: 0 }, { automatic: 1 }, { selected: 1 }, { outcome: 'partial' as const }])('holds when evidence changes %j', variation => {
  const { update } = fixture()
  update('save', '1')
  update('save', '2')
  expect(trend(update('save', '3', review, variation), scene).suggestion).toBeUndefined()
})

it.each([['Topic knowledge', 'briefing'], ['Finding the words', 'repeat'], ['None', undefined]])('handles repeated difficulty: %s', (obstacle, expected) => {
  const { update, read } = fixture()
  for (const id of ['1', '2', '3']) update('save', id, { ...review, self: 'partial', obstacle: obstacle! }, { outcome: 'partial' })
  expect(trend(read(), scene).suggestion).toBe(expected)
})

it('derives saved outcomes on the server, rejects forged drafts, retries once and clears without resurrection', async () => {
  const folder = isolated()
  vi.spyOn(process, 'cwd').mockReturnValue(folder)
  vi.stubEnv('DEEPSEEK_API_KEY', 'synthetic')
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json({ choices: [{ message: { content: 'PRIVATE_REPLY' } }] }))
    .mockResolvedValueOnce(Response.json({ choices: [{ message: { content: 'invalid' } }] })))
  const seed = SEED_SCENARIOS.find(item => item.id === scene)!
  const url = 'http://localhost/api/coach'
  const sessionId = crypto.randomUUID()
  const result = await POST(new NextRequest(url, { method: 'POST', body: JSON.stringify({
    scenario: { id: scene }, sessionId, messages: [{ role: 'ai', text: seed.aiFirstLine }, { role: 'user', text: 'PRIVATE_INPUT', id: 'one' }],
  }) }))
  const { summaryId } = await result.json()
  expect(summaryId).toBeTruthy()
  const save = () => PATCH(new NextRequest(url, { method: 'PATCH', body: JSON.stringify({
    action: 'save', revision: '', id: summaryId, review, outcome: 'achieved', owner: 'forged',
  }) }))
  expect((await save()).status).toBe(409)
  await DELETE(new NextRequest(url, { method: 'DELETE', headers: { 'x-coach-session': sessionId, 'x-coach-finish': '1' } }))
  const state = await (await save()).json()
  expect(state.rows[0]).toMatchObject({ outcome: 'not-assessed', total: 1, failures: 1 })
  expect(JSON.stringify(state)).not.toContain('PRIVATE')
  expect(await (await save()).json()).toEqual(state)
  expect(await (await GET(new NextRequest(url))).json()).toEqual(state)
  await PATCH(new NextRequest(url, { method: 'PATCH', body: JSON.stringify({ action: 'clear', revision: state.revision }) }))
  expect((await save()).status).toBe(409)
})

it.each([true, false])('verifies the accepted adjustment and undo after three handler sessions (complete: %s)', async successful => {
  const folder = isolated()
  vi.spyOn(process, 'cwd').mockReturnValue(folder)
  vi.stubEnv('DEEPSEEK_API_KEY', 'synthetic')
  const prompts: string[] = []
  const replies = ['What would you like?', 'I can bring you a new ribeye. Would that work?', 'Thank you.']
  vi.stubGlobal('fetch', vi.fn(async (_url, options) => {
    const body = JSON.parse(options.body)
    if (!body.response_format) prompts.push(body.messages[0].content)
    const content = body.response_format
      ? JSON.stringify({ translationZh: '示例', nextHints: { pillars: ['PRIVATE_HINT'], vocabulary: [] } })
      : replies[(prompts.length - 1) % replies.length]
    return Response.json({ choices: [{ message: { content } }] })
  }))
  const url = 'http://localhost/api/coach'
  const seed = SEED_SCENARIOS.find(item => item.id === scene)!
  async function complete(preference: boolean) {
    const sessionId = crypto.randomUUID()
    const messages = [{ role: 'ai', text: seed.aiFirstLine, id: 'opening' }]
    let summaryId = ''
    for (const text of ['I ordered medium-rare, but this steak is well-done.', successful ? 'Could you replace it?' : 'That is all.', successful ? 'Yes, please.' : 'Thank you.']) {
      messages.push({ role: 'user', text, id: crypto.randomUUID() })
      const response = await POST(new NextRequest(url, { method: 'POST', body: JSON.stringify({
        sessionId, scenario: { id: scene }, messages, preference, opportunity: { availability: 'available' },
      }) }))
      const data = await response.json()
      expect(response.status).toBe(200)
      summaryId = data.summaryId
      messages.push({ role: 'ai', text: data.aiReply, id: crypto.randomUUID() })
    }
    await DELETE(new NextRequest(url, { method: 'DELETE', headers: { 'x-coach-session': sessionId, 'x-coach-finish': '1' } }))
    return summaryId
  }
  let revision = ''
  async function write(action: string, id: string) {
    const assessment = successful ? review : { ...review, self: 'partial', obstacle: 'Finding the words' }
    const response = await PATCH(new NextRequest(url, { method: 'PATCH', body: JSON.stringify({ action, revision, id, review: assessment }) }))
    expect(response.status).toBe(200)
    const state = await response.json()
    revision = state.revision
    return state
  }
  for (let i = 0; i < 3; i++) {
    const state = await write('save', await complete(false))
    expect(state.rows[0]).toMatchObject({ total: 3, available: 2, opened: 0, outcome: successful ? 'achieved' : 'partial' })
    expect(JSON.stringify(state)).not.toContain('PRIVATE_HINT')
  }
  await write('accept', scene)
  const harder = await write('save', await complete(true))
  expect(harder.rows[0].level).toBe(successful ? 'intermediate+1' : 'intermediate')
  const instruction = successful ? 'Add one constraint' : 'address goal 2 naturally'
  expect(prompts.at(-3)).toContain(instruction)
  expect(prompts.at(-3)).not.toContain('Finding the words')
  if (!successful) expect(prompts.at(-2)).not.toContain(instruction)
  await write('undo', scene)
  await complete(true)
  expect(prompts.at(-3)).not.toContain(instruction)
  expect(prompts).toHaveLength(15)
})

it('pins Coach PostgreSQL to an isolated scratch schema without falling back to the learning connection', () => {
  const host = 'scratch.example.invalid'
  const endpoint = 'postgresql://fixture:fixture@' + host + '/english_wp1'
  const schema = 'wp2d_0000000000000001'
  const env = {
    DATABASE_URL: 'postgresql://fixture:fixture@learning.example/neondb',
    MAINTENANCE_DATABASE_URL: endpoint + '?sslmode=require&schema=' + schema,
    MAINTENANCE_DATABASE_TARGET: host + ':5432/english_wp1',
  }
  expect(() => isolatedCoachConnection(env)).toThrow()
  const pin = vi.spyOn(isolatedHost, 'isIsolatedHost').mockImplementation(name => name === host)
  onTestFinished(() => pin.mockRestore())
  const result = isolatedCoachConnection(env)
  expect(new URL(result.connectionString).searchParams.get('sslmode')).toBe('verify-full')
  expect(result.options).toBe('-c search_path=' + schema)
  expect(() => isolatedCoachConnection({ ...env, DATABASE_URL: endpoint })).toThrow()
  expect(() => isolatedCoachConnection({ ...env, MAINTENANCE_DATABASE_URL: endpoint + '?schema=public' })).toThrow()
  expect(() => isolatedCoachConnection({ ...env, DATABASE_URL: '' })).toThrow()
})

it('links a repeated gap to vetted material and retracts the focus on deletion', () => {
  const { update, read } = fixture()
  const fields = { ...review, self: 'partial' as const, obstacle: 'Topic knowledge' }
  for (const id of ['a','b','c']) update('save', id, fields, {
    goals: [true,false,true], outcome: 'partial', version: 'v1/assessment-1' })
  expect(rehearsal(read(), scene)).toMatchObject({ goal: 2, count: 3, brief: topicBrief(scene),
    question: 'What would you like me to do about it?' })
  expect(topicBrief('constructor')).toBeUndefined()
  expect(rehearsal(read(), 'generated-test')).toBeUndefined()
  update('accept')
  expect(rehearsal(read(), scene)?.goal).toBe(2)
  update('undo')
  expect(rehearsal(read(), scene)).toBeUndefined()
  update('delete', 'a')
  expect(rehearsal(read(), scene)).toBeUndefined()
})
