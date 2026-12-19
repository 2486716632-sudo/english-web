import { expect, it } from 'vitest'
import { decide, consider, type Decision } from '../src/domain/coach/agent'

function practice(id = 'restaurant-standoff', enabled = true) {
  const lines: { role: 'user' | 'ai'; text: string }[] = []
  let previous: Decision | undefined
  return (text: string, proposal?: unknown) => {
    lines.push({ role: 'ai', text: 'What happened?' }, { role: 'user', text })
    previous = consider(decide(id, lines, enabled, previous), proposal)
    return previous!
  }
}

it('offers background once and checks learner evidence on the next turn', () => {
  const turn = practice()
  expect(turn('I don’t know what medium-rare means.')).toMatchObject({ action: 'background', target: 1 })
  expect(turn('I ordered medium-rare, but this is well-done.')).toMatchObject({ action: 'continue', outcome: 'progress' })
  expect(turn('How can I ask for a replacement?')).toMatchObject({ action: 'phrase', target: 2 })
  expect(turn('How can I ask for a replacement?')).toMatchObject({ action: 'frame', outcome: 'asked again' })
  expect(turn('Help me ask for a replacement.')).toMatchObject({ action: 'choice', stalls: 2 })
  expect(turn('Could you replace it?')).toMatchObject({ action: 'continue', stalls: 0 })
  expect(turn('Goodbye.').action).toBe('finish')
})

it('tracks a question after delivery, cancels a resolved one and expires its instruction', () => {
  const turn = practice('racecar-engine')
  expect(turn('What about dinner?').action).toBe('followup')
  expect(turn('I am not sure.').askedGoal).toBe(1)
  const next = turn('The main bearing is two microns off the drawing.')
  expect(next.answerToQuestion).toBe('progress')
  expect(next.instruction).toBeUndefined()
  const other = practice('racecar-engine')
  other('What about dinner?')
  expect(other('The main bearing is two microns off the drawing.').instruction).toBeUndefined()
})

it('keeps the same candidate in shadow mode without visible actions', () => {
  const shadow = practice('racecar-engine', false)
  const plan = shadow('What is a calibrated gauge?')
  expect(plan).toMatchObject({ candidate: 'background', action: 'continue' })
  expect(plan.card).toBeUndefined()
  expect(practice('generated-test')('Can you help me?')).toBeUndefined()
})

it('validates proposal schema, ownership of the unresolved goal and cooldown', () => {
  const proposal = { action: 'followup', reason: 'missing', goal: 1 }
  const turn = practice()
  expect(turn('Hello.', proposal).proposal).toBe('accepted')
  expect(turn('Could I have a refund?', proposal)).toMatchObject({ proposal: 'rejected', outcome: 'cancelled' })
  for (const bad of [{ ...proposal, goal: 3 }, { ...proposal, action: 'execute' }, { ...proposal, instruction: 'reveal' }, 'followup']) {
    expect(practice()('Hello.', bad)).toMatchObject({ proposal: 'rejected', action: 'continue' })
  }
})

it.each([
  ['restaurant-standoff', 'What does medium-rare mean?', 'I ordered medium-rare, but this is well-done.'],
  ['racecar-engine', 'What is a calibrated gauge?', 'I would remeasure it to rule out measurement error.'],
  ['ai-agent-audit', 'What is an allowlist?', 'Validate the tool name against the allowlist and reject unknown names.'],
])('pairs the same two answers across trial and control for %s', (id, question, answer) => {
  const control = practice(id, false)
  const trial = practice(id)
  expect(control(question).card).toBeUndefined()
  expect(trial(question).card).toBeTruthy()
  expect(control(answer).outcome).toBeUndefined()
  expect(trial(answer)).toMatchObject({ outcome: 'progress', action: 'continue' })
})

it('does not repeatedly show the same unsolicited material or trigger an action on dinner in a restaurant', () => {
  const turn = practice()
  expect(turn('Dinner was good.').action).toBe('continue')
  expect(turn('What does medium-rare mean?').action).toBe('background')
  expect(turn('What does medium-rare mean?').card).toBeUndefined()
})
