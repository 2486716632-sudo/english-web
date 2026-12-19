import { expect, it } from 'vitest'
import { questionState, removeSelfAnswer } from '../src/domain/coach/questions'

const question = "I'd value knowing how much of the role is spent coordinating with drivers versus working alone."
const answer = "Wednesday works for me. I'd say roughly half the role is driver coordination, the rest independent planning."
const state = (text: string) => questionState([{role:'ai',text:question},{role:'user',text}])

it('keeps the date answer and removes the unsupported answer to the speaker’s own question', () => {
  expect(removeSelfAnswer(answer, state('Would Wednesday work for the next interview?'))).toBe('Wednesday works for me.')
})
it.each(['Half.', 'About half the role is driver coordination.'])('allows a learner-confirmed amount: %s', text => {
  expect(removeSelfAnswer(answer, state(text))).toBe(answer)
})
it('keeps a counterproposal and respects a different confirmed quantity', () => {
  const questions = questionState([{role:'ai',text:'How many training sessions are included?'},{role:'user',text:'Two training sessions.'}])
  expect(removeSelfAnswer('Three training sessions are included.', questions)).toBe('')
  expect(removeSelfAnswer('Could we have three training sessions?', questions)).toContain('three')
})
