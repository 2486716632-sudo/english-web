import { afterEach, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { SEED_SCENARIOS, isScenario } from '../src/domain/coach/scenarios'
import { POST as generate } from '../src/app/api/scene/generate/route'
import { POST as recommend } from '../src/app/api/scene/recommend/route'
import { DELETE, POST } from '../src/app/api/coach/route'
import { formatPracticeRate, summarizePractice } from '../src/app/coach/practice-metrics'

const messages = [{ role: 'ai', text: 'What happened?' }, { role: 'user', text: 'I checked the sample.' }]
const scenario = { id: 'racecar-engine', aiRole: 'teammate', setting: 'workshop', goals: [] }
function request(demo = false, scenarioId = scenario.id, turns = messages, sessionId = crypto.randomUUID(), requestId = crypto.randomUUID()) {
  const input = turns.map((message, index) => ({
    ...message,
    id: index === turns.length - 1 ? requestId : String(index),
    text: index === 0 ? SEED_SCENARIOS.find(scene => scene.id === scenarioId)?.aiFirstLine ?? message.text : message.text,
  }))
  return new NextRequest('http://127.0.0.1/api/coach', {
    method: 'POST', body: JSON.stringify({ sessionId, messages: input, scenario: { ...scenario, id: scenarioId }, demo }),
  })
}

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

it('counts access, selection and coverage with distinct denominators and deduplicates opportunities', () => {
  const base = { id: 'session/reply-1', availability: 'available' as const, opened: false, selected: false, autoShown: false }
  const metrics = summarizePractice([
    base, { ...base, opened: true }, { ...base, selected: true },
    { ...base, id: 'session/reply-2', availability: 'compact-screen' },
    { ...base, id: 'session/reply-3', autoShown: true },
  ])
  expect(metrics).toMatchObject({ total: 3, available: 2, opened: 1, selected: 1, autoShown: 1, unavailable: { 'compact-screen': 1 } })
  expect(formatPracticeRate(metrics.opened, metrics.available)).toBe('1/2 (50%)')
  expect(formatPracticeRate(metrics.available, metrics.total)).toBe('2/3 (67%)')
  expect(formatPracticeRate(0, 0)).toMatch(/no comparable/)
})

it.each(['provider failure', 'malformed feedback'])('keeps the reply and clears feedback after %s', async (problem) => {
  vi.stubEnv('DEEPSEEK_API_KEY', 'synthetic')
  const provider = vi.fn()
    .mockResolvedValueOnce(Response.json({ choices: [{ message: { content: 'What would you verify next?' } }] }))
  if (problem === 'provider failure') provider.mockRejectedValueOnce(new Error('private model error'))
  else provider.mockResolvedValueOnce(Response.json({ choices: [{ message: { content: '{broken syntax}' } }] }))
  vi.stubGlobal('fetch', provider)
  const response = await POST(request())
  expect(provider).toHaveBeenCalledTimes(2)
  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({ aiReply: 'What would you verify next?', feedbackStatus: 'unavailable', corrections: null, nextHints: { pillars: [], vocabulary: [] } })
})

it.each([
  ['racecar-engine', 'check first', 'calibrated gauge', 'next step'],
  ['restaurant-standoff', 'steak', 'medium-rare ribeye', 'bring you a new ribeye'],
  ['ai-agent-audit', 'handing off', 'allowlist', 'ship first'],
])('runs %s without calling a provider', async (id, firstReply, hint, secondReply) => {
  const provider = vi.fn().mockRejectedValue(new Error('Unexpected external call'))
  vi.stubGlobal('fetch', provider)
  const first = await POST(request(true, id))
  expect(first.status).toBe(200)
  expect(await first.json()).toMatchObject({
    aiReply: expect.stringContaining(firstReply),
    feedbackStatus: 'available',
    nextHints: { pillars: [expect.stringContaining(hint)] },
    isFinished: false,
  })
  const second = await POST(request(true, id, [...messages, ...messages]))
  expect(await second.json()).toMatchObject({
    aiReply: expect.stringContaining(secondReply),
    feedbackStatus: 'unavailable',
    nextHints: { pillars: [], vocabulary: [] },
    isFinished: false,
  })
  const third = await POST(request(true, id, [...messages, ...messages, ...messages]))
  expect(await third.json()).toMatchObject({ isFinished: true })
  expect(provider).not.toHaveBeenCalled()
})

it('rejects an unknown demo without falling back to a provider', async () => {
  vi.stubEnv('DEEPSEEK_API_KEY', 'synthetic')
  const provider = vi.fn()
  vi.stubGlobal('fetch', provider)
  expect((await POST(request(true, 'unknown'))).status).toBe(400)
  expect(provider).not.toHaveBeenCalled()
})

function completion(content: string) {
  return Response.json({ choices: [{ message: { content } }] })
}

it('validates the seed catalog and accepts a generated scene through the shared adapter', async () => {
  expect(SEED_SCENARIOS.every(isScenario)).toBe(true)
  vi.stubEnv('DEEPSEEK_API_KEY', 'synthetic')
  const provider = vi.fn().mockResolvedValueOnce(completion(JSON.stringify(SEED_SCENARIOS[0])))
  vi.stubGlobal('fetch', provider)
  const result = await generate(new NextRequest('http://localhost/api/scene/generate', {
    method: 'POST', body: JSON.stringify({ prompt: 'A workshop' }),
  }))
  const generated = await result.json()
  expect(generated.id).toMatch(/^generated-/)
  expect(generated.rubric).toBeUndefined()
  expect(isScenario(generated)).toBe(true)
  expect(provider).toHaveBeenCalledTimes(1)
})

it.each([generate, recommend])('rejects invalid scene output without repair or leaking content', async handler => {
  vi.stubEnv('DEEPSEEK_API_KEY', 'synthetic')
  const provider = vi.fn().mockResolvedValueOnce(completion('{"title":"sensitive marker"}'))
  vi.stubGlobal('fetch', provider)
  const result = await handler(new NextRequest('http://localhost/api/scene', {
    method: 'POST', body: JSON.stringify({ prompt: 'A workshop' }),
  }))
  expect(result.status).toBe(502)
  expect(await result.text()).not.toContain('sensitive marker')
  expect(provider).toHaveBeenCalledTimes(1)
})

it.each([
  ['restaurant-standoff', 'I need a refund.', 'manager approval'],
  ['restaurant-standoff', 'Can you replace it?', 'Confirm the requested doneness'],
  ['racecar-engine', 'Let us remeasure.', 'Do not invent readings'],
  ['racecar-engine', 'Replace the bearing.', 'Ask for a reason'],
])('conditions the role prompt for %s and %s', async (id, text, expected) => {
  vi.stubEnv('DEEPSEEK_API_KEY', 'synthetic')
  vi.stubEnv('COACH_MODEL', 'fixture-model')
  const provider = vi.fn()
    .mockResolvedValueOnce(completion('Can you clarify?'))
    .mockResolvedValueOnce(completion(JSON.stringify({
      translationZh: '请说明', nextHints: { pillars: [], vocabulary: [] }, isFinished: false,
    })))
  vi.stubGlobal('fetch', provider)
  const result = await POST(request(false, id, [messages[0], { role: 'user', text }]))
  expect(await result.json()).toMatchObject({ feedbackStatus: 'available' })
  expect(provider).toHaveBeenCalledTimes(2)
  const first = JSON.parse(provider.mock.calls[0][1].body)
  expect(first.messages[0].content).toContain(expected)
  expect(first).toMatchObject({ model: 'fixture-model', max_tokens: 512 })
  expect(JSON.parse(provider.mock.calls[1][1].body)).toMatchObject({
    max_tokens: 1024, response_format: { type: 'json_object' },
  })
})

it('stops after a transient first failure without retrying or returning provider details', async () => {
  vi.stubEnv('DEEPSEEK_API_KEY', 'synthetic')
  const provider = vi.fn().mockResolvedValueOnce(new Response('private marker', { status: 503 }))
  vi.stubGlobal('fetch', provider)
  const result = await POST(request())
  expect(result.status).toBe(502)
  expect(await result.text()).not.toContain('private marker')
  expect(provider).toHaveBeenCalledTimes(1)
})

it('guards against unsupported bearing history and invented runout in hints', async () => {
  vi.stubEnv('DEEPSEEK_API_KEY', 'synthetic')
  vi.stubEnv('COACH_MODEL', 'deepseek-flash')
  const provider = vi.fn()
    .mockResolvedValueOnce(completion('Use the same reference surface we used last time.'))
    .mockResolvedValueOnce(completion(JSON.stringify({
      translationZh: '请核对图纸',
      nextHints: { pillars: ['The runout is two microns over spec.', 'Let’s check the drawing.'], vocabulary: ['runout'] },
    })))
  vi.stubGlobal('fetch', provider)
  const result = await POST(request())
  expect(await result.json()).toMatchObject({
    aiReply: expect.stringContaining('drawing'),
    nextHints: { pillars: ['Let’s check the drawing.'], vocabulary: [] },
  })
  expect(JSON.parse(provider.mock.calls[0][1].body).thinking).toEqual({ type: 'disabled' })
})

it('shares a concurrent request and rejects conflicting reuse without extra provider calls', async () => {
  vi.stubEnv('DEEPSEEK_API_KEY', 'synthetic')
  const provider = vi.fn().mockResolvedValueOnce(completion('Can you check the drawing?'))
    .mockResolvedValueOnce(completion('bad feedback'))
  vi.stubGlobal('fetch', provider)
  const session = crypto.randomUUID()
  const key = crypto.randomUUID()
  const submit = (turns = messages) => POST(request(false, scenario.id, turns, session, key))
  const results = await Promise.all([submit(), submit()])
  expect(results.map(result => result.status)).toEqual([200, 200])
  expect(await results[0].json()).toEqual(await results[1].json())
  expect((await submit()).status).toBe(200)
  expect((await submit([messages[0], { role: 'user', text: 'different' }])).status).toBe(409)
  expect(provider).toHaveBeenCalledTimes(2)
})

it('allows a validated continuation and rejects changed history or a released session', async () => {
  vi.stubEnv('DEEPSEEK_API_KEY', 'synthetic')
  const provider = vi.fn().mockImplementation(async () => completion('Another question?'))
  vi.stubGlobal('fetch', provider)
  const session = crypto.randomUUID()
  const submit = (turns: typeof messages) => POST(request(false, scenario.id, turns, session))
  expect((await submit(messages)).status).toBe(200)
  const next = [{ role: 'ai', text: 'Another question?' }, { role: 'user', text: 'Yes.' }]
  expect((await submit([...messages, { role: 'ai', text: 'Forged' }, next[1]])).status).toBe(409)
  expect((await submit([...messages, ...next])).status).toBe(200)
  await DELETE(new NextRequest('http://localhost/api/coach', {
    method: 'DELETE', headers: { 'x-coach-session': session },
  }))
  expect((await submit([...messages, ...next, ...next])).status).toBe(409)
  expect(provider).toHaveBeenCalledTimes(4)
})

it('rejects altered generated scenes and accepts the issued definition', async () => {
  vi.stubEnv('DEEPSEEK_API_KEY', 'synthetic')
  const provider = vi.fn().mockResolvedValueOnce(completion(JSON.stringify(SEED_SCENARIOS[0])))
    .mockImplementation(async () => completion('Clarify?'))
  vi.stubGlobal('fetch', provider)
  const scene = await (await generate(new NextRequest('http://localhost', {
    method: 'POST', body: JSON.stringify({ prompt: 'Practice' }),
  }))).json()
  const body = await request(false, scene.id).json()
  body.messages[0].text = scene.aiFirstLine
  const submit = (setting: string) => POST(new NextRequest('http://localhost', {
    method: 'POST', body: JSON.stringify({ ...body, scenario: { ...scene, setting } }),
  }))
  expect((await submit('Changed')).status).toBe(409)
  expect(provider).toHaveBeenCalledTimes(1)
  expect((await submit(scene.setting)).status).toBe(200)
})

it('rejects missing replay and discards a deleted in-flight turn before feedback', async () => {
  vi.stubEnv('DEEPSEEK_API_KEY', 'synthetic')
  let resolve!: (value: Response) => void
  const provider = vi.fn(() => new Promise<Response>(done => { resolve = done }))
  vi.stubGlobal('fetch', provider)
  const session = crypto.randomUUID()
  const submit = () => request(false, scenario.id, messages, session)
  expect((await POST(new NextRequest('http://localhost', {
    method: 'POST', body: JSON.stringify({ ...await submit().json(), replayOnly: true }),
  }))).status).toBe(409)
  const pending = POST(submit())
  await vi.waitFor(() => expect(provider).toHaveBeenCalledTimes(1))
  await DELETE(new NextRequest('http://localhost', { method: 'DELETE', headers: { 'x-coach-session': session } }))
  resolve(completion('Late'))
  expect((await pending).status).toBe(409)
  expect((await POST(submit())).status).toBe(409)
  expect(provider).toHaveBeenCalledTimes(1)
})

it('trims long history and stops at 40 calls after a failed attempt', async () => {
  vi.stubEnv('DEEPSEEK_API_KEY', 'synthetic')
  const provider = vi.fn().mockResolvedValueOnce(new Response('', { status: 503 }))
    .mockImplementation(async () => completion('Clarify?'))
  vi.stubGlobal('fetch', provider)
  const session = crypto.randomUUID()
  const turns = [messages[0], { role: 'user', text: '测'.repeat(900) }]
  const submit = () => POST(request(false, scenario.id, turns, session))
  for (let i = 0; i < 3; i++) expect((await submit()).status).toBe(413)
  turns[1].text = 'check '.repeat(55)
  expect((await submit()).status).toBe(502)
  for (let i = 1; i <= 20; i++) {
    expect(await (await submit()).json()).toMatchObject({ stopped: i === 20, aiReply: 'Clarify?' })
    turns.push({ role: 'ai', text: 'Clarify?' }, turns[1])
  }
  expect(provider).toHaveBeenCalledTimes(40)
  for (const [, init] of provider.mock.calls.slice(1)) {
    const body = JSON.parse(init.body)
    expect(Buffer.byteLength(JSON.stringify(body.messages)) + 128 + 16 * body.messages.length)
      .toBeLessThanOrEqual(body.response_format ? 2048 : 4096)
  }
})

it('does not confirm an invented restaurant approval', async () => {
  vi.stubEnv('DEEPSEEK_API_KEY', 'synthetic')
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => completion('Your refund has been approved.')))
  const result = await POST(request(false, 'restaurant-standoff'))
  expect((await result.json()).aiReply).toContain('check with my manager')
})

it.each([
  ['He has 2 samples.', 'has', true],
  ['He has 3 samples.', 'has', false],
  ['He does not have 2 samples.', 'does not have', false],
])('checks the proposed edit before returning %s without another call', async (optimized, correct, allowed) => {
  vi.stubEnv('DEEPSEEK_API_KEY', 'synthetic')
  const original = 'He have 2 samples.'
  const provider = vi.fn().mockResolvedValueOnce(completion('Which samples?'))
    .mockResolvedValueOnce(completion(JSON.stringify({
      translationZh: '哪些样品？', nextHints: { pillars: [], vocabulary: [] },
      corrections: { original, optimized, hasError: true,
        auditDetails: [{ type: 'Grammar', wrong: 'have', correct, why: '主谓一致' }] },
    })))
  vi.stubGlobal('fetch', provider)
  const result = await POST(request(false, scenario.id, [messages[0], { role: 'user', text: original }]))
  const data = await result.json()
  expect(data.aiReply).toBe('Which samples?')
  expect(data.corrections?.optimized ?? null).toBe(allowed ? optimized : null)
  expect(provider).toHaveBeenCalledTimes(2)
})

it.each([
  ['restaurant-standoff', 'I ordered yesterday.', 'You ordered this evening?', 'When did you receive'],
  ['ai-agent-audit', 'The executor does not validate the tool name.', 'It is not checking anything.', 'how the executor checks'],
])('guards the observed Flash assumption for %s', async (id, text, raw, safe) => {
  vi.stubEnv('DEEPSEEK_API_KEY', 'synthetic')
  vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(completion(raw)).mockResolvedValueOnce(completion('bad feedback')))
  const response = await POST(request(false, id, [messages[0], { role: 'user', text }]))
  expect((await response.json()).aiReply).toContain(safe)
})

it.each([true, false])('binds agent=%s to a session and changes only the next role instruction', async agent => {
  vi.stubEnv('DEEPSEEK_API_KEY', 'synthetic')
  const provider = vi.fn().mockImplementation(async (_url, options) => {
    const body = JSON.parse(options.body)
    return completion(body.response_format ? JSON.stringify({
      translationZh: '说明', nextHints: { pillars: [], vocabulary: [] },
      proposal: { action: 'followup', reason: 'missing', goal: 1 },
    }) : body.messages[0].content.includes('unresolved goal') ? 'Can you pull up the inspection record?' : 'Go on.')
  })
  vi.stubGlobal('fetch', provider)
  const session = crypto.randomUUID()
  const submit = async (turns: typeof messages, mode: boolean) => POST(new NextRequest('http://localhost', {
    method: 'POST', body: JSON.stringify({ ...await request(false, scenario.id, turns, session).json(), agent: mode }),
  }))
  const first = await (await submit(messages, agent)).json()
  expect(first.aiReply).toBe('Go on.')
  expect(first.decision?.action).toBe(agent ? 'followup' : undefined)
  const next = [...messages, { role: 'ai', text: first.aiReply }, { role: 'user', text: 'I am unsure.' }]
  expect((await submit(next, !agent)).status).toBe(409)
  const second = await (await submit(next, agent)).json()
  expect(second.aiReply).toBe(agent ? 'Which part and what discrepancy are we talking about?' : 'Go on.')
  expect(second.decision?.instruction).toBeUndefined()
  expect(second.decision?.askedGoal).toBe(agent ? 1 : undefined)
  expect(JSON.parse(provider.mock.calls[3][1].body).messages.at(-1).content).toContain(second.aiReply)
  expect(provider).toHaveBeenCalledTimes(4)
})

it.each([
  ['restaurant-standoff', 'What does medium-rare mean?', 'Medium-rare means a warm red center. Is something wrong?', true],
  ['restaurant-standoff', 'What does medium-rare mean?', 'Were you expecting medium-rare?', false],
  ['restaurant-standoff', 'What does medium-rare mean?', 'Medium-rare might mean a red center.', false],
  ['ai-agent-audit', 'What is an allowlist?', 'An allowlist is a list of explicitly permitted function names or API endpoints.', true],
  ['ai-agent-audit', 'What is an allowlist?', "An allowlist is a list of things you explicitly permit — anything not on it gets rejected. In your case, it'd be a list of valid function names the handoff step is allowed to pass to execution, so a hallucinated call gets blocked instead of run.", true],
  ['ai-agent-audit', 'What does an allowlist mean here? Explain the general idea first. Then give one example from our tool handoff in a separate sentence.', "An allowlist is just an explicit list of what's permitted — anything not on the list gets rejected by default, rather than only blocking known-bad things. In your tool handoff, the receiving agent would only execute function calls whose names appear on a pre-approved schema list, so that fabricated call would never run. Does your framework already expose a tool schema you could check against?", true],
  ['ai-agent-audit', 'I’m not sure what an allowlist means yet. Before we get into the definition, just tell me whether we use an allowlist at the handoff.', "I can't tell you whether you use one — I don't know your pipeline yet. Do you currently check anything at the handoff, like validating a tool name or function signature before the next agent calls it?", false],
  ['ai-agent-audit', 'What is an allowlist?', 'An allowlist at the handoff is a gatekeeper that only lets pre-approved tool names pass through to execution, rejecting anything else. So a call to your known `search_docs` tool gets through, while a fabricated `fetch_billing_credits` call is blocked before it ever runs. Does your framework let you enforce that check at the handoff, or would it need to happen downstream?', true],
  ['ai-agent-audit', 'What is an allowlist?', "I'd use one here — a strict allowlist at that handoff is exactly where I'd put the gate. It stops an unregistered function call from ever reaching execution, regardless of which agent produced it.", true],
  ['ai-agent-audit', 'What is an allowlist?', "I'd use one here.", false],
  ['ai-agent-audit', 'What is an allowlist?', 'We use an allowlist at the handoff. It logs unregistered function calls.', false],
  ['ai-agent-audit', 'What is an allowlist?', 'An allowlist means only tool names on the approved list get passed through to execution at the handoff. Anything not on the list — like that fabricated function call — gets rejected and never reaches the executor.', true],
  ['ai-agent-audit', 'What is an allowlist?', 'Got it — an allowlist at that handoff. What would you put on it, and which handoff exactly are you targeting?', false],
  ['ai-agent-audit', 'What is an allowlist?', 'We use an allowlist at the handoff.', false],
  ['ai-agent-audit', 'What is an allowlist?', 'We use an allowlist at the handoff. Here is a list of function names from the logs.', false],
  ['ai-agent-audit', 'What is an allowlist?', 'Think of the allowlist as a roster. Recognized functions proceed to execution. Unfamiliar names are denied.', true],
  ['ai-agent-audit', 'What is an allowlist?', 'Unknown calls are refused. Approved functions can proceed. That is how the allowlist works at the handoff.', true],
  ['ai-agent-audit', 'What is an allowlist?', 'The allowlist is part of the handoff. The executor logs unregistered calls for review.', false],
  ['ai-agent-audit', 'What is an allowlist?', 'We use an allowlist. Registered functions run. Unknown calls are never blocked.', false],
  ['ai-agent-audit', 'What is an allowlist?', 'Would the allowlist let approved functions proceed and block unknown calls?', false],
  ['ai-agent-audit', 'What is an allowlist?', 'An allowlist names approved tools. But it does not block other calls in this pipeline.', false],
  ['ai-agent-audit', 'What is an allowlist?', 'The allowlist tells us which functions may run; unknown names are refused before execution.', true],
  ['racecar-engine', 'What is a calibrated gauge?', 'A calibrated gauge is checked against a reference standard.', true],
])('reconciles the delivered explanation for %s (%s, %s)', async (id, text, reply, covered) => {
  vi.stubEnv('DEEPSEEK_API_KEY', 'synthetic')
  const provider = vi.fn().mockResolvedValueOnce(completion(reply)).mockResolvedValueOnce(completion('bad feedback'))
  vi.stubGlobal('fetch', provider)
  const body = await request(false, id, [messages[0], { role: 'user', text }]).json()
  const result = await POST(new NextRequest('http://localhost', {
    method: 'POST', body: JSON.stringify({ ...body, agent: true }),
  }))
  const data = await result.json()
  expect(data.aiReply).toBe(reply)
  expect(data.decision.action).toBe(covered ? 'continue' : 'background')
  expect(Boolean(data.decision.card)).toBe(!covered)
  expect(Boolean(data.decision.backgroundCoveredByRole)).toBe(covered)
  expect(provider).toHaveBeenCalledTimes(2)
})

it.each(['social', 'service', 'technical', 'negotiation', 'interview', 'debate', 'constructor'])(
  'binds the private %s plan to the generated scene and only the partner call', async mode => {
    vi.stubEnv('DEEPSEEK_API_KEY', 'synthetic')
    const plan = { mode, motive: 'private test motive', limit: 'no authorization',
      criteria: ['name issue', 'give reason', 'suggest option'] }
    const provider = vi.fn()
      .mockResolvedValueOnce(completion(JSON.stringify({ ...SEED_SCENARIOS[3], plan })))
      .mockResolvedValueOnce(completion('What happened next?'))
      .mockResolvedValueOnce(completion('{}'))
    vi.stubGlobal('fetch', provider)
    const scene = await (await generate(new NextRequest('http://localhost', {
      method: 'POST', body: JSON.stringify({ prompt: 'Test', agent: true }),
    }))).json()
    expect(scene.plan).toBeUndefined()
    expect(scene.mode).toBe(mode === 'constructor' ? undefined : mode)
    const body = await request(false, scene.id).json()
    body.messages[0].text = scene.aiFirstLine
    const response = await POST(new NextRequest('http://localhost', {
      method: 'POST', body: JSON.stringify({ ...body, scenario: scene, agent: true }),
    }))
    expect(response.status).toBe(200)
    expect(provider).toHaveBeenCalledTimes(3)
    expect(provider.mock.calls[1][1].body.includes(plan.motive)).toBe(mode !== 'constructor')
    expect(provider.mock.calls[2][1].body).not.toContain(plan.motive)
  })

it.each([true, false])('carries verified evidence and reopens a withdrawn goal (role evidence %s)', async roleEvidence => {
  vi.stubEnv('DEEPSEEK_API_KEY', 'synthetic')
  const plan = { mode: 'technical', motive: 'find evidence', limit: 'no approval',
    criteria: ['name issue', 'propose test', 'explain purpose'] }
  const feedback = JSON.stringify({ translationZh: '测试', nextHints: { pillars: [], vocabulary: [] } })
  const provider = vi.fn()
    .mockResolvedValueOnce(completion(JSON.stringify({ ...SEED_SCENARIOS[0], plan })))
  for (const [state, quote] of [['met', 'measure it'], ['reopened', 'withdraw that test']]) {
    const observations = [{ goal: 2, state, quote }]
    provider.mockResolvedValueOnce(completion(JSON.stringify({ move: 'challenge', line: 'What evidence?',
      observations: roleEvidence ? observations : [] }))).mockResolvedValueOnce(completion(
        roleEvidence ? feedback : JSON.stringify({ ...JSON.parse(feedback), observations })))
  }
  vi.stubGlobal('fetch', provider)
  const scene = await (await generate(new NextRequest('http://localhost', {
    method: 'POST', body: JSON.stringify({ prompt: 'Test', agent: true }),
  }))).json()
  const sessionId = crypto.randomUUID()
  const messages = [{ role: 'ai', text: scene.aiFirstLine, id: crypto.randomUUID() }]
  for (const [text, state] of [['I will measure it.', 'met'], ['I withdraw that test.', 'reopened']]) {
    messages.push({ role: 'user', text, id: crypto.randomUUID() })
    const response = await POST(new NextRequest('http://localhost', {
      method: 'POST', body: JSON.stringify({ sessionId, messages, scenario: scene, agent: true }),
    }))
    const data = await response.json()
    expect(data.goalProgress).toEqual([{ goal: 2, state, turn: messages.length / 2 }])
    expect(data.move).toBe('challenge')
    const roleMessages = JSON.parse(provider.mock.calls.at(-2)![1].body).messages
    expect(JSON.parse(provider.mock.calls.at(-2)![1].body).response_format).toBeUndefined()
    expect(roleMessages).toHaveLength(2)
    const payload = JSON.parse(roleMessages[1].content.split('\n')[0])
    expect(payload.learner).toBe(text)
    if (state === 'reopened') {
      expect(payload.exchanges.at(-1).learner).toBe('I will measure it.')
      expect(payload.current).toEqual({ partner: 'What evidence?', learner: text })
    }
    expect(data.observations).toBeUndefined()
    expect(data.aiReply).toBe('What evidence?')
    messages.push({ role: 'ai', text: data.aiReply, id: crypto.randomUUID() })
  }
  expect(JSON.parse(provider.mock.calls[3][1].body).messages[0].content).toContain('{"goal":2,"state":"met","evidence":"measure it"}')
  expect(JSON.parse(provider.mock.calls[3][1].body).messages[0].content).toContain('Last move: challenge')
  expect(provider).toHaveBeenCalledTimes(5)
})

it.each([[true, 'unsupported'], [false, 'unsupported'], [false, 'role']] as const)('binds translation and hints within two calls (complete: %s, issue: %s)', async (complete, issue) => {
  vi.stubEnv('DEEPSEEK_API_KEY', 'synthetic')
  const plan = { mode: 'debate', motive: 'private objective', limit: 'no invented history',
    criteria: ['position', 'reason', 'compromise'] }
  const revision = 'Could staffing become a problem?'
  const provider = vi.fn()
    .mockResolvedValueOnce(completion(JSON.stringify({ ...SEED_SCENARIOS[0], plan })))
    .mockResolvedValueOnce(completion(JSON.stringify({ move: 'counter', line: 'This is the busiest season.' })))
    .mockResolvedValueOnce(completion(JSON.stringify({ issue, revision, roleQuote: 'This is the busiest season.',
      translationZh: '原稿', nextHints: { pillars: [], vocabulary: [] }, revisedZh: complete ? '人手会成问题吗？' : undefined, revisedHints: ['We could rotate shifts.'] })))
  vi.stubGlobal('fetch', provider)
  const scene = await (await generate(new NextRequest('http://localhost', {
    method: 'POST', body: JSON.stringify({ prompt: 'Debate', agent: true }),
  }))).json()
  const body = await request(false, scene.id).json()
  body.messages[0].text = scene.aiFirstLine
  const response = await POST(new NextRequest('http://localhost', {
    method: 'POST', body: JSON.stringify({ ...body, scenario: scene, agent: true }),
  }))
  expect(await response.json()).toMatchObject(complete
    ? { aiReply: revision, translationZh: '人手会成问题吗？', nextHints: { pillars: ['We could rotate shifts.'] }, feedbackStatus: 'available' }

    : { aiReply: 'This is the busiest season.', translationZh: '原稿', nextHints: { pillars: [] }, feedbackStatus: 'available' })
  expect(provider).toHaveBeenCalledTimes(3)
  expect(provider.mock.calls[2][1].body).toContain('Before translating')
  expect(provider.mock.calls[2][1].body).not.toContain(plan.motive)
})

it('retains a short learner turn under a verbose generated role plan', async () => {
  vi.stubEnv('DEEPSEEK_API_KEY', 'synthetic')
  const plan = { mode: 'debate', motive: 'ask', limit: 'no approval',
    criteria: ['a', 'b', 'c'].map(key => key.repeat(164)) }
  const seed = { ...SEED_SCENARIOS[0], description: 'B'.repeat(800), userRole: 'L'.repeat(370),
    setting: 'Park', aiRole: 'Opponent', aiFirstLine: 'Tell me more.' }
  const provider = vi.fn()
    .mockResolvedValueOnce(completion(JSON.stringify({ ...seed, plan })))
    .mockResolvedValueOnce(completion(JSON.stringify({ move: 'counter', line: 'What about costs?' })))
    .mockResolvedValueOnce(completion(JSON.stringify({ translationZh: '费用呢？', nextHints: { pillars: [], vocabulary: [] } })))
  vi.stubGlobal('fetch', provider)
  const scene = await (await generate(new NextRequest('http://localhost', {
    method: 'POST', body: JSON.stringify({ prompt: 'Debate', agent: true }),
  }))).json()
  expect(scene.mode).toBe('debate')
  const body = await request(false, scene.id).json()
  body.messages[0].text = scene.aiFirstLine
  body.messages[1].text = 'What else should we consider?'
  const response = await POST(new NextRequest('http://localhost', {
    method: 'POST', body: JSON.stringify({ ...body, scenario: scene, agent: true }),
  }))
  expect(response.status).toBe(200)
  expect(provider.mock.calls[1][1].body).toContain('no approval')
  expect(provider.mock.calls[1][1].body).toContain('What else should we consider?')
})
