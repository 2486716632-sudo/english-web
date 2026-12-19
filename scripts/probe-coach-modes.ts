import { roleCases, roleScene } from './coach-role-cases'
import { scenePlan } from '../src/bootstrap/coach-scenes'
import { NextRequest } from 'next/server'
import { POST as generate } from '../src/app/api/scene/generate/route'
import { POST as turn } from '../src/app/api/coach/route'

async function run() {
  if (!process.argv.includes('--live')) throw new Error('Requires --live')
  process.env.COACH_MODEL = 'deepseek-flash'
  process.env.DEEPSEEK_BASE_URL = 'https://api.deepseek.com'
  const fixed = process.argv.includes('--fixed')
  const trace = fixed && process.argv.includes('--trace')
  let stages: Record<string, unknown> = {}
  const matrix = process.argv.includes('--matrix')
  const transfer = process.argv.includes('--transfer')
  const subset = process.argv.filter(x => x.startsWith('--mode=')).map(x => x.slice(7))
  const handover = process.argv.includes('--handover')
  const send = globalThis.fetch
  let calls = 0
  let metered = 0
  let input = 0
  let output = 0
  globalThis.fetch = async (url, init) => {
    const body = String(init?.body)
    if (!String(url).startsWith('https://api.deepseek.com/') || calls >= (fixed ? Math.min(32, ((subset.length || 4) + Number(handover)) * 8) : matrix ? Math.min(42, (subset.length || 6) * 7) : process.argv.includes("--story") ? 11 : 45) ||
        Buffer.byteLength(body) > 6500 || JSON.parse(body).max_tokens > 2048) throw new Error('Budget')
    calls++
    const response = await send(url, init)
    const payload = await response.clone().json()
    const usage = payload.usage
    const content = payload.choices[0].message.content
    if (!content.trim()) console.log('blank response', payload.choices[0].finish_reason)

    try {
      const parsed = JSON.parse(content)
      if (process.argv.includes('--unseen') && parsed.plan) console.log('generated plan', parsed.plan)
      const obs = parsed.observations
      if ((process.argv.includes('--changes') || process.argv.includes('--unseen'))) console.log('synthetic evidence', JSON.stringify(obs))
      if (Array.isArray(obs)) console.log(body.includes('translationZh') ? 'feedback proposals' : 'role proposals',
        obs.map(item => [item.goal, item.state, !!item.priorQuote]))
    } catch { /* shape separately reported */ }
    if (body.includes('Fictional roleplay')) {
      let shape = 'plain'
      try {
        const value = JSON.parse(content.trim().replace(/^`{3}(?:json)?\s*|\s*`{3}$/gi, ''))
        if (value?.line) shape = 'structured'
        if (trace) Object.assign(stages, { raw: value.line, owner: value.owner, alternate: value.alternate })
        if ((process.argv.includes('--changes') || process.argv.includes('--unseen'))) console.log('draft', value.owner, value.fact, value.line)
      } catch { /* The route handles malformed output. */ }
      console.log('partner', shape, payload.choices[0].finish_reason)
    }
    if (body.includes('translationZh')) {
      if (trace) {
        const { draft } = JSON.parse(JSON.parse(body).messages.at(-1).content)
        stages.checked = draft
        try {
          const { issue, roleQuote, revision, revisedZh, revisedHints } = JSON.parse(content)
          Object.assign(stages, { issue, roleQuote, revision, hasTranslation: !!revisedZh, hints: revisedHints?.length })
        } catch { stages.issue = 'invalid JSON' }
      }
      const review = body.includes('Before translating')
      let issue
      try { issue = JSON.parse(content).issue } catch { issue = 'invalid' }
      console.log('review', review, issue ?? '-')
    }
    metered++
    input += usage.prompt_tokens
    output += usage.completion_tokens
    if (input * 0.3 + output * 1.2 > 45000) throw new Error("Cost limit")
    return response
  }
  const request = (data: unknown) => new NextRequest('http://localhost/api/coach', {
    method: 'POST', body: JSON.stringify(data),
  })
  if (fixed) {
    const selected = roleCases.filter(c => subset.length ? subset.includes(c.mode) : !['debate', 'interview'].includes(c.mode))
    if (handover) {
      selected.push({
        mode: 'technical', learner: 'Designer writing the report', partner: 'Reviewer checking drawings',
        setting: 'Design review handover', motive: 'Keep the review assignments clear',
        opening: 'I will check the drawings. What will you do?',
        goals: ['Offer to write a report', 'Discuss assignments', 'Confirm the final plan'],
        turns: ['I will write the report. What are you doing?', 'I withdraw my report offer. Who is checking the drawings?',
          'I can take over the drawings if you write the report. Would you agree?',
          'Let us keep the original split instead. I will write the report. What will you do?'],
      })
    }
    if (!selected.length || selected.length > 4) throw Error('Select one to four modes')
    for (const c of selected) {
      const scenario = roleScene(c)
      const sessionId = crypto.randomUUID()
      const messages = [{id: crypto.randomUUID(), role: 'ai', text: c.opening}]
      for (const [i, text] of c.turns.entries()) {
        stages = { mode: c.mode, turn: i + 1, learner: text }
        messages.push({ id: crypto.randomUUID(), role: 'user', text })
        const response = await turn(request({sessionId, messages, scenario, agent:true}))
        const data = await response.json()
        if (trace) console.log('TRACE', JSON.stringify({ ...stages, final: data.aiReply, feedback: data.feedbackStatus }))
        const state = c.goals.map((_, index) => data.goalProgress?.find((item: {goal:number}) => item.goal === index+1)?.state ?? '-')
        console.log('RESULT', c.mode, i+1, response.status, data.feedbackStatus, state.join('/'), data.aiReply ?? data.error)
        if (!response.ok || data.replyUnavailable) break
        messages.push({id: crypto.randomUUID(), role:'ai', text:data.aiReply})
      }
    }
    console.log({calls,metered,input,output})
    return
  }
  const story = process.argv.includes('--story')
  const cases = process.argv.includes('--unseen') ? [
    ['service', 'I am a hotel guest. You are the front desk clerk. Goals: request a late checkout, give reason, ask about fees.', '', 'Could I check out at 2 pm? My train leaves at 5. Is there a fee?', 'Actually I no longer need late checkout.'],
    ['technical', 'I am a quality engineer. You are the production supervisor. Goals: describe defect, propose inspection, explain purpose.', '', 'The weld has a surface crack. I propose a dye penetrant inspection to check for other surface cracks.', 'I withdraw the dye penetrant proposal.'],
    ['interview', 'I am a candidate for a library assistant job. You interview me. Goals: describe experience, name skill, give example.', '', 'I volunteered at a library. I am organized. I sorted returned books by shelf number.', 'Actually I only watched someone sort books.'],
    ['debate', 'I favor school uniforms. You oppose them. Goals: state position, explain a reason, offer compromise.', '', 'I support uniforms because choosing clothing is stressful. I propose optional uniforms on Fridays.', 'I withdraw the Friday compromise.'],
    ['negotiation', 'I am a caterer. You are a wedding planner. Goals: quote price, specify menu, propose deposit.', '', 'I quote $900 for a vegetarian menu. I propose a $200 deposit.', 'I withdraw the deposit proposal but the price and menu stay.'],
    ['social', 'I am a new neighbor. You are another neighbor. Goals: introduce yourself, share a hobby, suggest an activity.', '', 'I am Alex. I enjoy gardening. We could visit the community garden Saturday.', 'Saturday no longer works for me.'],
  ] : process.argv.includes('--changes') ? [
    ['service', 'I am a bike rental clerk. You are a tourist. Goals: suggest pickup day, quote price, offer a helmet.', '', 'Pickup is Monday. It costs $40. I can include a helmet.', 'I withdraw Monday and the helmet. The price still stands.'],
    ['negotiation', 'I am renting a rehearsal room from you. Goals: name a day, propose a rate, ask about equipment.', '', 'Friday suits me. I propose $80. Is a piano available?', 'I withdraw that.'],
  ] : transfer ? [
    ['service', 'I ask a museum clerk to move my tour. Goals: identify tour, give date, ask about options. Explore an alternative with Could we.', '', 'My sculpture tour is on Monday. Could we move it to Thursday? What options do I have?', 'Thursday no longer works. How about Friday instead?'],
    ['interview', 'I interview for a design position. Ask me about a prototype failure. Goals: identify failure, explain cause, describe validation.', '', 'The prototype cracked at a sharp corner because stress concentrated there. I tested a rounded version under the same load.', 'Actually, I only planned the test. I never ran it.'],
    ['debate', 'I advocate longer public park hours. Oppose me. Goals: position, reason, compromise. Discuss a tradeoff with Would you rather.', '', 'I support longer hours because shift workers need access. We could limit the extension to Saturdays.', 'I withdraw the Saturday proposal but still want longer hours.'],
  ] : [
    ['service', 'I need to change a library reservation. Ask for title, new date, pickup location. No confirmed changes yet.', 'I need a change.', 'Move my Dune reservation to Friday at Central Library.', 'Actually Friday will not work. I need to check my calendar.'],
    ['negotiation', 'I sell packaging machines. Buyer wants a discount. Goals: state price, justify price, propose tradeoff.', 'We can talk.', 'It costs $8000 because installation is included. I can cut 5% for ten units.', 'I withdraw the discount. Installation still stands.'],
    ['technical', 'I report pump vibration to an engineer. Goals: name symptom, propose test, explain test purpose.', 'Something is off.', 'The pump vibrates. Measure acceleration to check for imbalance.', 'I take back that test proposal. What other evidence should we gather?'],
    ['interview', 'Job interview about teamwork. Goals: describe conflict, personal action, measurable outcome.', 'We worked together.', 'Sales and engineering disagreed on scope. I led a workshop and cut delays by 20%.', 'Correction: we never measured delays. That number was a guess.'],
    ['debate', 'Debate free bus fares. I support them. Goals: state position, provide reason, answer budget objection.', 'It is complicated.', 'I support free buses because they improve access. Parking fees could fund them.', 'I withdraw the parking fee proposal. I still support free buses.'],
    ['social', 'I meet a hiking club member. I describe my last walk, share a feeling and invite them along.', 'Hello.', 'I walked by the lake and felt relaxed. Want to join me next time?', 'Actually I cannot go next weekend.'],
  ]
  const replacements = [
    'I checked. Tuesday, June 8 at Central Library works. What happens next?',
    'Instead, I offer staff training for an order of eight. Would that address your concern?',
    'The vibration started Monday under full load at the motor end. Compare readings at two loads to isolate a load-dependent cause.',
    'Sales wanted speed and engineering wanted full testing. I split the rollout into two stages. Both leads signed the plan.',
    'I propose a limited weekend pilot funded by a fixed grant, with a ridership review before expansion.',
  ]
  replacements.push('How about a short walk on Tuesday instead?')
  for (const [index, [mode, prompt, sparse, full, correction]] of cases.entries()) {
    if (matrix && subset.length && !subset.includes(mode)) continue
    if (!matrix && process.argv[3] && process.argv[3] !== mode) continue
    const scene = await (await generate(request({ agent: true, prompt: mode + ': ' + prompt }))).json()
    if (scene.error) console.log('Generation failed', scene.error)
    console.log(mode, scene.mode, scene.userRole, scene.aiRole, scene.goals?.map((g: {text:string}) => g.text))
    if ((process.argv.includes('--changes') || process.argv.includes('--unseen'))) console.log('public', scene.description)
    if (story || matrix) console.log('Event', scenePlan(scene.id)?.event)
    if (scene.mode !== mode) continue
    for (const branch of matrix ? [[full, "What else should we consider?", correction]] : story ? [[sparse, "I cancel the entire negotiation. Please stop."], [full, "What matters most to you personally?", "Our positions are incompatible. There is no deal."]] : [[sparse], [full, correction, replacements[index]]]) {
      const messages = [{ id: crypto.randomUUID(), role: 'ai', text: scene.aiFirstLine }]
      const sessionId = crypto.randomUUID()
      for (const text of branch) {
        messages.push({ id: crypto.randomUUID(), role: 'user', text })
        const response = await turn(request({ sessionId, messages, scenario: scene, agent: true }))
        const data = await response.json()
        if (!response.ok || data.replyUnavailable) {
          console.log('turn failed', response.status, data.replyUnavailable ? 'blank reply' : data.error)
          break
        }
        console.log(data.story?.result, data.move, data.aiReply, data.goalProgress?.map((g: {goal:number;state:string}) => g.goal+g.state), data.feedbackStatus, { calls, input, output })
        if (!data.aiReply || data.feedbackStatus !== 'available') break
        messages.push({ id: crypto.randomUUID(), role: 'ai', text: data.aiReply })
      }
    }
  }
  console.log({ calls, metered, input, output })
}
run().catch(() => { console.error('Probe stopped'); process.exitCode = 1 })
