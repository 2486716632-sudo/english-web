import { expect, it } from 'vitest'
import { assessPractice } from '../src/domain/coach/assessment'
import { checkedFeedback } from '../src/domain/coach/feedback'
import { SEED_SCENARIOS } from '../src/domain/coach/scenarios'

const steak = 'I ordered medium-rare, but this steak is well-done.'
const request = 'Could you replace it with a medium-rare ribeye?'
const offer = 'I can bring you a new ribeye cooked medium-rare. Would that work for you?'
const accept = 'Yes, that would be great.'
function review(id: string, answers: string[], proposal = offer, interrupted = false) {
  const lines = answers.flatMap((text, i) => [
    { role: 'ai' as const, text: i === 2 ? proposal : 'What happened?' },
    { role: 'user' as const, text },
  ])
  return assessPractice(SEED_SCENARIOS.find(s => s.id === id)!, lines, interrupted)
}

it.each<[string, string[], string]>([
  ['restaurant-standoff', [steak, request, accept], 'achieved'],
  ['restaurant-standoff', [steak, request, 'Nice music.'], 'partial'],
  ['racecar-engine', ['The main bearing is two microns off the drawing.',
    'I’d remeasure it with a calibrated gauge to rule out measurement error.',
    'Let’s remeasure it twice and check that both readings are within the drawing tolerance.'], 'achieved'],
  ['ai-agent-audit', ['The planner proposed a fake call and the executor accepted it without checking.',
    'Validate the tool name against the allowlist and reject unknown names.',
    'Ship that check first. Give it a fake tool name and verify nothing runs.'], 'achieved'],
  ['racecar-engine', ['What is for dinner?', 'Dinner tonight?', 'When is dinner?'], 'unachieved'],
  ['restaurant-standoff', [], 'not-assessed'],
])('matches the reference outcome for %s %j', (id, answers, expected) => {
  const result = review(id, answers)
  expect(result.outcome).toBe(expected)
  for (const evidence of result.evidence) {
    if (evidence) expect(answers[evidence.turn - 1]).toBe(evidence.quote)
  }
})

it.each(['I can check with the manager about a refund.', 'What would you like?', 'I cannot replace it.'])(
  'requires a concrete offer before counting agreement with %s', proposal => {
    expect(review('restaurant-standoff', [steak, request, accept], proposal).evidence[2]).toBeNull()
  })

it('separates help requests, rejection, interrupted practice and missing rubrics', () => {
  expect(review('restaurant-standoff', ['How can I ask for a replacement?', 'I do not want a refund.', 'Yes, but not that.']).evidence).toEqual([null, null, null])
  expect(review('restaurant-standoff', [steak], offer, true).outcome).toBe('not-assessed')
  expect(assessPractice({ ...SEED_SCENARIOS[0], rubric: undefined }, []).outcome).toBe('not-assessed')
})

const original = 'He have 2 samples.'
const edit = { type: 'grammar', wrong: 'have', correct: 'has', why: '主谓一致' }
const feedback = { original, hasError: true, optimized: 'He has 2 samples.', auditDetails: [edit] }

it('accepts an evidenced correction and keeps optional wording distinct', () => {
  expect(checkedFeedback(feedback, original)?.auditDetails).toEqual([edit])
  const nativeUpgrade = { expression: 'He has 2 specimens.', why: '可选表达' }
  expect(checkedFeedback({ ...feedback, hasError: false, nativeUpgrade }, original)).toMatchObject({
    optimized: '', auditDetails: [], nativeUpgrade,
  })
})

it.each([
  { ...feedback, original: 'Someone else' },
  { ...feedback, optimized: 'He has 3 samples.', auditDetails: [{ ...edit, wrong: 'have 2', correct: 'has 3' }] },
  { ...feedback, optimized: 'He has no samples.' },
  { ...feedback, optimized: 'He does not have 2 samples.', auditDetails: [{ ...edit, correct: 'does not have' }] },
  { ...feedback, auditDetails: [{ ...edit, wrong: 'does' }] },
  { ...feedback, hasError: false },
])('suppresses unsupported edit %j', data => {
  expect(checkedFeedback(data, original)).toBeNull()
})
