import { expect, it } from 'vitest'
import { resolveTurns } from '../src/domain/coach/director'
import { scenes } from '../scripts/coach-branches'
import a from './fixtures/coach-director/sparse.json'
import b from './fixtures/coach-director/detail.json'
import c from './fixtures/coach-director/confirm.json'

it('replays both replies and prevents premature closure across all six domains', () => {
  expect(scenes).toHaveLength(30)
  const inputs = scenes.map(([role,x,y],id) => ({ id, role, goals:[x,y], learner:'', prior:'' }))
  const left = resolveTurns(inputs, JSON.stringify(a))
  const right = resolveTurns(inputs, JSON.stringify(b))
  const complete = left.map((step,i) => i % 2 ? step : right[i])
  const sparse = right.map((step,i) => i % 2 ? step : left[i])
  expect(sparse.every(step => step.action === 'ask')).toBe(true)
  expect(sparse.filter(step => step.mask === 0)).toHaveLength(27)
  expect(complete.filter(step => step.action === 'recap')).toHaveLength(26)
  const final = resolveTurns(inputs.map((input,i) => ({
    ...input, prior: complete[i].line, priorAction: complete[i].action, learner: 'Yes, that is exactly right.',
  })), JSON.stringify(c))
  expect(final.filter(step => step.blocked).map(step => step.id)).toEqual([0,5])
  expect(final.filter(step => step.action === 'close')).toHaveLength(26)
  expect(final.every((step,i) => step.action !== 'close' || complete[i].action === 'recap')).toBe(true)
  expect(() => resolveTurns(inputs, JSON.stringify(c))).toThrow()
  expect(() => resolveTurns(inputs, JSON.stringify({ turns: [...a.turns.slice(1), a.turns[1]] }))).toThrow()
})
