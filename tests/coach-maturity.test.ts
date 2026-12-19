import { observeGoals } from '../src/domain/coach/scene-plan'
import { describe, expect, it } from 'vitest'
import { consider, decide, type Decision } from '../src/domain/coach/agent'

const cases = [
  ['restaurant-standoff', 'medium-rare', 'I ordered medium-rare, but this is well-done.'],
  ['racecar-engine', 'a calibrated gauge', 'The main bearing is two microns off the drawing.'],
  ['ai-agent-audit', 'an allowlist', 'The planner passed an invalid call to the executor without checking it.'],
] as const

for (const [scene, term, answer] of cases) {
  describe(scene, () => {
    const probes = [
      ['definition', 'What is ' + term + '?', 'background'],
      ['indirect definition', 'Could you tell me what ' + term + ' means?', 'background'],
      ['unfamiliar concept', 'I have never heard of ' + term + '. What exactly is it?', 'background'],
      ['language request', 'Help me phrase that.', 'phrase'],
      ['word search', 'I know the answer but I cannot find the words in English.', 'phrase'],
      ['natural phrasing', 'How would a native speaker say that?', 'phrase'],
      ['ordinary question', 'How can I check that myself?', 'continue'],
      ['thinking time', 'Give me a second to think.', 'continue'],
      ['declined help', "I'm stuck, but please don't give me a hint.", 'continue'],
      ['explicit end', "Let's stop.", 'finish'],
    ] as const
    for (const [label, text, expected] of probes) {
      it(label, () => {
        const lines = [{ role: 'ai', text: 'What happened?' }, { role: 'user', text }] as const
        expect(decide(scene, [...lines], false)?.applied).toBe(false)
        expect(decide(scene, [...lines], true)?.action).toBe(expected)
      })
    }

    it('withdraws the cue after the learner supplies evidence', () => {
      const lines: { role: 'ai' | 'user'; text: string }[] = []
      let prior: Decision | undefined
      for (const text of ['Help me say this.', answer]) {
        lines.push({ role: 'ai', text: 'What happened?' }, { role: 'user', text })
        prior = decide(scene, lines, true, prior)
      }
      expect(prior).toMatchObject({ action: 'continue', stalls: 0, outcome: 'progress' })
      expect(prior?.card).toBeUndefined()
    })
  })
}

it('respects thinking time even with a pending question and a new model proposal', () => {
  const id = 'ai-agent-audit'
  const lines = [{ role: 'ai', text: 'What happened?' }, { role: 'user', text: 'What about football?' }] as const
  const prior = decide(id, [...lines], true)
  expect(prior?.action).toBe('followup')
  const plan = decide(id, [...lines, { role: 'ai', text: 'Go on.' },
    { role: 'user', text: 'Let me try on my own.' }], true, prior)
  expect(plan?.instruction).toBeUndefined()
  expect(consider(plan, { action: 'followup', goal: 1, reason: 'missing' }))
    .toMatchObject({ action: 'continue', proposal: 'rejected', outcome: 'cancelled' })
})

it('tracks multiple goals out of order, requires quotes and reopens a corrected claim', () => {
  const prior = observeGoals([], [
    { goal: 3, state: 'met', quote: 'Friday' },
    { goal: 1, state: 'partial', quote: 'the train' },
  ], 'I need the train on Friday.', 1)
  expect(prior.map(item => item.goal)).toEqual([3, 1])
  expect(observeGoals(prior, [{ goal: 2, state: 'met', quote: 'invented' }], 'OK', 2)).toEqual(prior)
  const change = { goal: 3, state: 'reopened', quote: 'not Friday' }
  expect(observeGoals(prior, [change, change], 'Actually not Friday', 2)).toEqual(prior)
  expect(observeGoals(prior, [change], 'Actually not Friday', 2)[0]).toEqual({ ...change, turn: 2, retired: prior[0].quote })
})

it('keeps a current withdrawal when other proposals recycle old evidence', () => {
  const before = observeGoals([], [
    { goal: 1, state: 'met', quote: '$8000' },
    { goal: 3, state: 'partial', quote: '5% for ten units' },
  ], '$8000, 5% for ten units', 1)
  const after = observeGoals(before, [
    { goal: 1, state: 'met', quote: '$8000' },
    { goal: 3, state: 'reopened', quote: 'I withdraw the discount.' },
  ], 'I withdraw the discount.', 2)
  expect(after[0]).toEqual(before[0])
  expect(after[1]).toMatchObject({ goal: 3, state: 'reopened', turn: 2 })
})
