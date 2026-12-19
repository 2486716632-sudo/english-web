import { expect, it } from 'vitest'
import { turnDirection, reconcileGoals, checkedRevision, parsePlan, partnerDirection, unlockedConcern, parseMove, storyResult, observeGoals } from '../src/domain/coach/scene-plan'

const concern = 'I prefer flexible hours'
const input = { mode: 'negotiation', motive: 'agree', limit: 'no promises',
  criteria: ['offer', 'explain', 'adapt'], event: { after: 1, concern } }
const plan = parsePlan(input)!
const goals = observeGoals([], [1, 2, 3].map(goal => ({ goal, state: 'met', quote: 'offer' })), 'My offer', 1)

it('gates private preferences by prior evidence and releases once', () => {
  expect(partnerDirection(plan)).not.toContain(concern)
  expect(partnerDirection(plan, goals)).toContain(concern)
  const raw = JSON.stringify({ move: 'reveal', line: 'Could we adjust?' })
  expect(parseMove(raw, plan.mode, unlockedConcern(plan, goals)).line).toBe(concern + '. Could we adjust?')
  expect(parseMove(raw, plan.mode, unlockedConcern(plan, goals, true)).move).toBeUndefined()
  expect(unlockedConcern(plan, [{ ...goals[0], state: 'partial' }])).toBeUndefined()
  expect(parsePlan({ ...input, event: { after: 1, concern: 'I approved the refund.' } })?.event).toBeUndefined()
})

it('revises the estimate when a premise is withdrawn', () => {
  expect(storyResult(goals, null, '', '').result).toBe('achieved')
  const revised = observeGoals(goals, [{ goal: 1, state: 'reopened', quote: 'withdraw' }], 'I withdraw', 2)
  expect(unlockedConcern(plan, revised)).toBeUndefined()
  expect(storyResult(revised, null, '', '').result).toBe('partial')
})

it.each(['cancelled', 'impasse'])('requires current evidence and a closing line for %s', kind => {
  const ending = { kind, quote: 'stop here' }
  expect(storyResult([], ending, 'stop here', 'Understood.').result).toBe(kind)
  expect(storyResult([], ending, 'continue', 'Understood.').result).toBe('undetermined')
  expect(storyResult([], ending, 'stop here', 'Why?').result).toBe('undetermined')
})

it('replays the preference question without duplicating the line or withdrawing an offer', () => {
  const text = 'What matters most to you personally?'
  const line = concern + '.'
  const raw = JSON.stringify({ move: 'reveal', line })
  expect(parseMove(raw, plan.mode, concern).line).toBe(line)
  expect(observeGoals(goals, [{ goal: 3, state: 'reopened', quote: text }], text, 2)).toEqual(goals)
})

it.each([
  ['What if the venue closes?', 'obstacle'],
  ['Could we meet outdoors?', 'alternative'],
  ['Would you rather wait or leave?', 'tradeoff'],
])('unlocks a fictional %s without double questions', (twist, kind) => {
  const current = parsePlan({ ...input, event: { after: 2, concern: twist } })!
  expect(current.event?.kind).toBe(kind)
  expect(partnerDirection(current)).not.toContain(twist)
  expect(unlockedConcern(current, goals)).toBe(twist)
  const raw = JSON.stringify({ move: 'reveal', line: 'What next?' })
  expect(parseMove(raw, current.mode, twist).line).toBe(twist)
  expect(parseMove(JSON.stringify({ move: 'reveal', line: 'This could happen.' }), current.mode, twist).line).toBe(twist)
  expect(unlockedConcern(current, goals, true)).toBeUndefined()
})

it('uses a different model question when a probe repeats the previous one', () => {
  const prior = 'What specifically did you do inside that workshop, and what made you choose that approach over the alternatives you considered?'
  const line = 'Before we widen out, what was the specific action you took in it, and why that approach over the alternatives you considered?'
  const alternate = 'What was at stake for the two teams?'
  const raw = JSON.stringify({ move: 'probe', line, alternate })
  expect(parseMove(raw, 'interview', undefined, prior).line).toBe(alternate)
  expect(parseMove(raw, 'interview', undefined, 'What happened?').line).toBe(line)
})

it('detects a repeated question even with an intervening response', () => {
  const raw = JSON.stringify({ move: 'clarify', line: 'Good. What time was it booked for?', alternate: 'Is a different day possible?' })
  expect(parseMove(raw, 'service', undefined, ['Sure. What time was it booked for?', 'Let me check.']).line)
    .toBe('Is a different day possible?')
})

it('consumes a verbatim tradeoff even when the model labels it advance', () => {
  const event = 'Would you rather wait or leave?'
  const line = 'Timing matters. ' + event
  const raw = JSON.stringify({ move: 'advance', line })
  expect(parseMove(raw, 'debate', event)).toMatchObject({ move: 'reveal', line: event })
  expect(parseMove(raw, 'debate').move).toBe('advance')
})

it('keeps a request for options when replacing an unrelated date', () => {
  const old = observeGoals([], [{ goal: 3, state: 'met', quote: 'What options do I have?' }],
    'What options do I have?', 1)
  const text = 'Thursday no longer works. How about Friday instead?'
  expect(observeGoals(old, [{ goal: 3, state: 'reopened', quote: text }], text, 2)).toEqual(old)
})

it('limits second-pass revisions to enabled, non-repeated partner lines', () => {
  const prior = 'What did you do at the workshop?'
  const data = { issue: 'unsupported', revision: 'Could that increase demand?' }
  expect(checkedRevision(data, prior, true)).toBe(data.revision)
  expect(checkedRevision(data, prior, false)).toBeUndefined()
  expect(checkedRevision({ ...data, revision: prior }, prior, true)).toBeUndefined()
  expect(checkedRevision({ ...data, issue: 'override' }, prior, true)).toBeUndefined()
})

it('recognizes a repeated question about test results phrased differently', () => {
  const prior = 'Good start. What did that test actually show, and how did you decide the rounded version counted as a pass?'
  const line = 'What did the test results actually show, and what threshold made you call it a pass?'
  const alternate = 'How did you choose the material?'
  expect(parseMove(JSON.stringify({ line, alternate, move: 'probe' }), 'interview', undefined, prior).line).toBe(alternate)
})

it.each([
  'I can check availability and confirm it here.',
  'A librarian will follow up with you.',
  'We already see the most trouble in the park on Saturdays.',
])('uses a conditional alternative instead of an unsupported claim: %s', line => {
  const alternate = 'Availability might depend on the time.'
  const raw = JSON.stringify({ line, alternate, move: 'offer' })
  expect(parseMove(raw, 'service').line).toBe(alternate)
  expect(checkedRevision({ issue: 'role', revision: line }, '', true)).toBeUndefined()
})

it('answers a request for a new angle without recycling a prior question', () => {
  const alternate = 'A stress simulation could help identify weak points.'
  const raw = JSON.stringify({ line: 'What did the retest show?', alternate, move: 'probe' })
  expect(parseMove(raw, 'interview', undefined, '', 'What else should we consider?').line).toBe(alternate)
})

it('preserves a refusal to confirm and checks plain dialogue too', () => {
  expect(parseMove("I can’t confirm that without approval.", 'service').line).toBe("I can’t confirm that without approval.")
  expect(parseMove('I can confirm it here.', 'service').line).not.toBe('I can confirm it here.')
})

it('restricts a specific withdrawal to its matching evidence across both passes', () => {
  const before = observeGoals([], [
    { goal: 2, state: 'met', quote: 'shift workers need access' },
    { goal: 3, state: 'met', quote: 'limit the extension to Saturdays' },
  ], 'shift workers need access; limit the extension to Saturdays', 1)
  const text = 'I withdraw the Saturday proposal but still want longer hours.'
  const proposals = [2,3].map(goal => ({ goal, state: 'reopened', quote: text }))
  const after = observeGoals(before, proposals, text, 2)
  expect(after.map(g => g.state)).toEqual(['met', 'reopened'])
  expect(observeGoals(after, proposals, text, 2)[0]).toEqual(before[0])
})

it('preserves the original failure when a test was only planned', () => {
  const old = observeGoals([], [
    { goal: 1, state: 'partial', quote: 'The prototype cracked' },
    { goal: 3, state: 'partial', quote: 'I tested a rounded version' },
  ], 'The prototype cracked. I tested a rounded version.', 1)
  const quote = 'Actually, I only planned the test. I never ran it.'
  const changes = [1,3].map(goal => ({ goal, state: 'reopened', quote }))
  expect(observeGoals(old, changes, quote, 2).map(item => item.state)).toEqual(['partial', 'reopened'])
})

it('accepts fenced objects without speaking malformed planning fields', () => {
  const fence = String.fromCharCode(96).repeat(3)
  expect(parseMove(fence + 'json\n{"line":"Hello."}\n' + fence, 'social').line).toBe('Hello.')
  for (const bad of ['Here is JSON: {"line":"Hello"}', '{"line":"oops"', '["hidden"]', 'assistant: hello']) {
    expect(() => parseMove(bad, 'social')).toThrow()
  }
  expect(parseMove('   ', 'social').line).toBe('')
})

it('distinguishes a proposal from invented dates and checks the alternate and revision too', () => {
  const line = 'Your booking is for tomorrow.'
  const alternate = 'Could Thursday work instead?'
  const raw = JSON.stringify({ line, alternate, move: 'offer' })
  expect(parseMove(raw, 'service', undefined, '', 'I booked Monday.').line).toBe(alternate)
  expect(parseMove(raw, 'service', undefined, '', 'I booked tomorrow.').line).toBe(line)
  expect(checkedRevision({issue:'unsupported', revision:line}, '', true, 'Monday')).toBeUndefined()
  expect(parseMove('The price is 50.', 'service', undefined, '', '500').line).not.toContain('50')
})

it('rejects a withdrawal pointing at another goal’s evidence', () => {
  const first = observeGoals([], [{goal:1,state:'met',quote:'shift workers'}], 'shift workers', 1)
  expect(observeGoals(first, [{goal:1,state:'reopened',priorQuote:'Saturday',quote:'I withdraw it'}],
    'I withdraw it', 2)).toEqual(first)
})

it('prevents one correction from spreading across goals in the feedback pass', () => {
  const before = observeGoals([], [
    { goal: 2, state: 'met', quote: 'stress concentrated there' },
    { goal: 3, state: 'met', quote: 'a rounded version under the same load' },
  ], 'stress concentrated there; a rounded version under the same load', 1)
  const quote = 'Actually, I only planned the test. I never ran it.'
  const role = observeGoals(before, [{goal:3, state:'reopened', quote, priorQuote:before[1].quote}], quote, 2)
  const after = reconcileGoals(before, role, [{goal:2, state:'reopened', quote}], quote, 2)
  expect(after.map(item => item.state)).toEqual(['met','reopened'])
})

it('holds ambiguous duplicate retractions without overwriting prior evidence', () => {
  const quote = 'I take that back.'
  expect(observeGoals(goals, [1,2].map(goal => ({goal, state:'reopened', quote})), quote, 2)).toEqual(goals)
})

it('drops stage directions about participants without suppressing other people', () => {
  const roles = ['Job candidate interviewing for a design position', 'Hiring manager conducting an interview']
  const event = (concern: string) => parsePlan({ ...input, event: { after: 1, concern } }, roles)?.event
  expect(event('What if the candidate blames the users instead of the design?')).toBeUndefined()
  expect(event('What if the manager disagrees?')).toBeUndefined()
  expect(event('What if the designer disagrees?')?.kind).toBe('obstacle')
  expect(event('What if you disagree?')?.kind).toBe('obstacle')
})

it('keeps a withdrawn term out of the buyer reply even when previously supported', () => {
  const initial = 'I can cut 5% for ten units.'
  const before = observeGoals([], [{ goal: 3, state: 'met', quote: initial }], initial, 1)
  const answer = 'I withdraw the discount. Installation still stands.'
  const draft = { move: 'counter', line: 'If you can commit to ten units, the 5% returns.',
    observations: [{goal:3, state:'reopened', quote:'I withdraw the discount.', priorQuote:initial}] }
  const alternate = 'Could we discuss payment terms instead?'
  const speak = (extra: object) => parseMove(JSON.stringify({...draft,...extra}), 'negotiation',
    undefined, '', answer, initial + answer, before).line
  expect(speak({alternate})).toBe(alternate)
  expect(speak({})).not.toContain('5%')
  expect(speak({line:'The 5% is off the table.'})).toBe('The 5% is off the table.')
})

it('switches angles if a statement restates the previous technical advice', () => {
  const prior = 'Consider checking bearing temperature and shaft alignment too; elevated temperature could point to bearing wear, while misalignment would show as vibration tied to shaft speed.'
  const line = 'Gather bearing temperature and shaft alignment readings; elevated temperature suggests bearing wear, misalignment shows vibration tied to shaft speed.'
  const alternate = 'Comparing several loads might clarify when the vibration starts.'
  expect(parseMove(JSON.stringify({line, alternate, move:'advance'}), 'technical', undefined, prior).line).toBe(alternate)
})

it.each([
  ['test', 'Measure acceleration', 'check for imbalance'],
  ['inspection', 'Review the packaging', 'identify cracks'],
])('resolves a named %s separately from its purpose', (noun, action, purpose) => {
  const old = observeGoals([], [
    {goal:2, state:'met', quote:action}, {goal:3, state:'partial', quote:purpose},
  ], action + ' to ' + purpose, 1)
  const quote = 'I take back that ' + noun + ' proposal.'
  const tasks = ['Describe the symptom', 'Propose a specific ' + noun, 'Explain the purpose of the proposed ' + noun]
  const proposals = old.map(item => ({goal:item.goal, state:'reopened', quote, priorQuote:item.quote}))
  expect(observeGoals(old, proposals, quote, 2, tasks).map(item => item.state)).toEqual(['reopened','partial'])
})

it('keeps the rejected detail out of subsequent dialogue but permits an explicit return', () => {
  const initial = observeGoals([], [{goal: 1, state: 'met', quote: 'Tuesday works'}], 'Tuesday works', 1)
  const revoked = observeGoals(initial, [{goal:1, state:'reopened', quote:'Tuesday no longer works'}],
    'Tuesday no longer works', 2)
  const raw = JSON.stringify({move:'offer', line:'Tuesday is an option.', alternate:'A different date might work.'})
  const respond = (text: string) => parseMove(raw, 'service', undefined, '', text, 'Tuesday works', revoked).line
  expect(respond('What else should I prepare?')).toBe('A different date might work.')
  expect(respond('Tuesday works again.')).toBe('Tuesday is an option.')
})

it('blocks a withdrawn figure even if it appears in an alternate', () => {
  const prior = observeGoals([], [{goal:1,state:'met',quote:'10% off'}], '10% off', 1)
  const revoked = observeGoals(prior, [{goal:1,state:'reopened',quote:'I retract that'}], 'I retract that', 2)
  const raw = JSON.stringify({move:'offer', line:'We still have 10% off.', alternate:'We could do 10% off.'})
  expect(parseMove(raw, 'negotiation', undefined, '', 'Anything else?', '10% off', revoked).line).not.toContain('10%')
})

it('changes a recurring topic on request and permits a direct follow-up', () => {
  const prior = [
    'I need the images usable for internal comms, so I want usage rights.',
    'I can live without the discount but I need internal comms use.',
  ]
  const line = 'Internal comms use matters most, so I need that confirmed in writing.'
  const alternate = 'My other concern is turnaround time.'
  const raw = JSON.stringify({line, alternate, move:'advance'})
  const answer = 'What else matters to you as my client?'
  expect(parseMove(raw, 'negotiation', undefined, prior, answer).line).toBe(alternate)
  expect(parseMove(raw, 'negotiation', undefined, prior, 'Which rights matter most?').line).toBe(line)
  expect(checkedRevision({issue:'repeat',revision:line}, prior[1], true, '', prior, answer)).toBeUndefined()
})

it('checks a previously unlocked event again against this turn’s retraction', () => {
  const old = observeGoals([], [{goal:3,state:'met',quote:'Saturday only'}], 'Saturday only', 1)
  const event = 'Would you rather extend hours only on weekends or keep them as they are?'
  const quote = 'I withdraw the Saturday proposal.'
  const raw = JSON.stringify({move:'reveal', line:event, observations:[{goal:3,state:'reopened', quote}]})
  const result = parseMove(raw, 'debate', event, '', quote, quote, old)
  expect(result.move).toBe('acknowledge')
  expect(result.line).not.toContain('weekends')
  expect(observeGoals(old, result.observations, quote, 2)[0].state).toBe('reopened')
})

it('prioritizes correction over a request for more ideas and accepts a negative recap', () => {
  const text = 'Monday no longer works. What else should I prepare?'
  expect(turnDirection(text)).toMatch(/^Correction/)
  expect(turnDirection('What else matters to you?')).toContain('independent new priority')
  const prior = observeGoals([], [{goal:1, state:'met', quote:'Monday'}], 'Monday', 1)
  const line = 'Monday is out. I can keep my schedule open.'
  const raw = JSON.stringify({line, move:'acknowledge', alternate:'My hobbies include hiking.',
    observations:[{goal:1, state:'reopened', quote:'Monday no longer works'}]})
  expect(parseMove(raw, 'interview', undefined, '', text, 'Monday', prior).line).toBe(line)
})

it('detects the same request after a fresh acknowledgement', () => {
  const prior = "I'd like to hear how the team handles urgent delivery delays."
  const line = "Wednesday is fine. I'd like to hear how you'd handle an urgent delivery delay."
  const alternate = 'A calendar invitation would help.'
  expect(parseMove(JSON.stringify({line, alternate, move:'advance'}), 'interview', undefined, prior,
    'Would Wednesday work?').line).toBe(alternate)
})

it('replays a repeated indirect request after a fresh date confirmation', () => {
  const prior = "I'd like to hear how you'd handle a delayed shipment."
  const line = "Wednesday works for me. Tell me how you'd handle a delayed shipment."
  const alternate = 'Wednesday works for me.'
  expect(parseMove(JSON.stringify({line,alternate}), 'interview', undefined, prior, 'Would Wednesday work?').line).toBe(alternate)
})

it('separates an ambiguous withdrawal from two named changes across calls', () => {
  const before = observeGoals([], ['Monday','discount','installation'].map((quote,i) =>
    ({goal:i+1,state:'met',quote})), 'Monday discount installation', 1)
  const change = (goal:number,quote:string) => ({goal,state:'reopened',quote,priorQuote:before[goal-1].quote})
  expect(observeGoals(before,[change(1,'I withdraw that')],'I withdraw that',2)).toEqual(before)
  const answer = 'I withdraw Monday and the discount.'
  const first = observeGoals(before,[change(1,answer)],answer,2)
  const both = reconcileGoals(before,first,[change(2,answer)],answer,2)
  expect(both.map(g=>g.state)).toEqual(['reopened','reopened','met'])
})

it('accepts the same evidence with a final period but preserves a different assessment', () => {
  const text = 'Pickup is Monday.'
  const role = observeGoals([], [{goal:1,state:'partial',quote:'Pickup is Monday'}], text, 1)
  const review = (quote:string) => reconcileGoals([], role, [{goal:1,state:'met',quote}], text, 1)
  expect(review(text)[0].state).toBe('met')
  expect(review('Monday')[0].state).toBe('partial')
})

it('does not speak an ambiguous mass cancellation or append a repeated request', () => {
  const before = observeGoals([], [{goal:1,state:'met',quote:'Friday'}, {goal:2,state:'met',quote:'$80'}], 'Friday $80', 1)
  expect(parseMove('{"line":"Everything is cancelled."}', 'negotiation', undefined, '', 'I withdraw that.', '', before).move).toBe('clarify')
  const prior = "Pay structure matters most to me; I'd like to hear how compensation is set for this role."
  const line = "Wednesday works for me. I'd like to hear how compensation is set for this role."
  expect(parseMove(JSON.stringify({line}), 'interview', undefined, prior, 'Would Wednesday work?').line).toBe('Wednesday works for me.')
})

it('keeps a question, a proposal and an established condition distinct', () => {
  const answer = 'Is a piano available?'
  const line = 'A piano is available.'
  const alternate = 'Would you like to check first?'
  const run = (background: string, source: string) => parseMove(JSON.stringify({
    line, alternate, fact: { claim: line, source },
  }), 'negotiation', undefined, '', answer, answer, [], [], background).line
  expect(run('', answer)).toBe(alternate)
  expect(run('A piano is not available.', line)).toBe(alternate)
  expect(run(line, line)).toBe(line)
  expect(parseMove(JSON.stringify({line:answer}), 'service').line).toBe(answer)
  expect(parseMove(JSON.stringify({line:'If a piano is available, I could play.'}), 'service').line).toContain('could play')
})

it('does not let the partner undertake the other party’s work', () => {
  const line = 'I will prepare your proposal.'
  const alternate = 'Could we discuss the scope first?'
  const run = (owner:string) => parseMove(JSON.stringify({owner,line,alternate}), 'negotiation').line
  expect(run('learner')).toBe(alternate)
  expect(run('self')).toBe(line)
})

it('checks the spoken promise even when its owner label is wrong', () => {
  const alternate = 'Could we agree on a pickup time?'
  const run = (line:string, answer:string) => parseMove(JSON.stringify({owner:'self',line,alternate}),
    'service', undefined, '', answer).line
  expect(run("That's fine, and I'll include a helmet for you.", 'I can include a helmet.')).toBe(alternate)
  expect(run('I will send the drawings.', 'I can send drawings.')).toBe(alternate)
  expect(run('I can meet on Friday.', 'I can meet on Friday.')).toBe('I can meet on Friday.')
})

it('ignores an unrelated citation without turning a preference into a fact', () => {
  const line = "I'd want a written agreement."
  const fact = {claim:'I have availability.',source:'partner'}
  expect(parseMove(JSON.stringify({line,fact}), 'negotiation').line).toBe(line)
})

it('checks the assertion before a trailing condition, preserving verification requests', () => {
  const line = 'A helmet is included at no extra cost.'
  const alternate = 'We also have locks and a rear rack if you want to carry gear.'
  expect(parseMove(JSON.stringify({line,alternate}), 'service').line).toBe('I can’t confirm that yet.')
  const check = 'Let me check what equipment is included.'
  expect(parseMove(JSON.stringify({line:check}), 'service').line).toBe(check)
})

it('preserves requests or checks carrying a mistaken third-party ownership label', () => {
  for (const line of ["I'll check with the manager.", 'Thanks for clarifying. Tell me about your experience.']) {
    expect(parseMove(JSON.stringify({line, owner:'third'}), 'service').line).toBe(line)
  }
})

it('blocks unsupported operating times across domains', () => {
  for (const line of ['Our standard checkout is noon.', 'The door locks after noon.', 'The gate closes at dusk.']) {
    expect(parseMove(JSON.stringify({line}), 'service').line).toBe('I can’t confirm that yet.')
  }
})

it('allows new harmless fictional details while retaining role checks', () => {
  const mode = 'service'
  const run = (line:string, answer:string) => parseMove(JSON.stringify({line, owner:'self'}),
    mode, undefined, '', answer, answer, [], [], '', true).line
  expect(run('We have a luggage room.', 'Can I leave my bag here?')).toBe('We have a luggage room.')
  expect(run('I will send the drawings.', 'I will send the drawings.')).toBe('I can’t confirm that yet.')
})

it.each([
  'Understood, Monday is withdrawn. Which date would you like to suggest instead?',
  "I'd like to know how route planning is prioritized when deliveries run late.",
  'What information would you need to provide an estimate?',
])('keeps an information request despite a learner owner label: %s', line => {
  expect(parseMove(JSON.stringify({line,owner:'learner'}), 'interview', undefined, '', 'I withdraw Monday as an option.').line).toBe(line)
})

it('preserves a personal answer before an unsupported commitment', () => {
  const line = 'Wednesday works for me; I can confirm that date for the next interview.'
  const alternate = 'I enjoy route planning.'
  expect(parseMove(JSON.stringify({line,alternate}), 'interview', undefined, '',
    'Would Wednesday work for the next interview?').line).toBe('Wednesday works for me.')
})

it('allows personal preferences but keeps withdrawn terms out of fictional replies', () => {
  const line = 'Tuesday works for me.'
  const raw = JSON.stringify({ line, alternate: 'Another day could work.' })
  const run = (retired?: string) => parseMove(raw, 'social', undefined, '', 'What day suits you?', '',
    retired ? [{goal:1, state:'reopened', quote:'I withdraw that.', turn:2, retired}] : [], [], '', true)
  expect(run().line).toBe(line)
  expect(run('Tuesday').line).not.toBe(line)
})

it('keeps a solicited recap while blocking the same reply to a different question', () => {
  const line = "I'll bring fruit salad and drinks."
  const alternate = 'We could meet by the gate.'
  const run = (text:string) => parseMove(JSON.stringify({line,alternate}), 'social', undefined,
    line, text, text, [], [], '', true).line
  expect(run('What would you like to bring yourself?')).toBe(line)
  expect(run('Where would you like to meet?')).toBe(alternate)
  const recap = "I'll bring drinks and fruit salad."
  expect(parseMove(JSON.stringify({line:recap, alternate}), 'social', undefined,
    line, 'What would you like to bring yourself?', '', [], [], '', true).line).toBe(recap)
})
