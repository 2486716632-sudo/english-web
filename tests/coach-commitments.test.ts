import { expect, it } from 'vitest'
import { commitmentHistory } from '../src/domain/coach/commitments'

it.each([
  ['I will bring sandwiches.', "I’ll bring a blanket and lemonade.", 'I take back the sandwich offer.'],
  ['I will send the report.', "I’ll check the drawings.", 'I withdraw my report offer.'],
])('keeps withdrawals and offers attached to their speakers: %s', (offer, reply, change) => {
  const events = commitmentHistory([
    { role: 'user', text: offer }, { role: 'ai', text: reply }, { role: 'user', text: change },
    { role: 'user', text: 'Can I take over?' }, { role: 'user', text: 'If needed I will take over.' },
    { role: 'user', text: 'I can take over instead.' },
  ])
  expect(events.map(e => [e.speaker, e.quote])).toEqual([
    ['learner', offer], ['partner', reply], ['learner', change], ['learner', 'I can take over instead.'],
  ])
})
