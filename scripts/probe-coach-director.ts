import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createCoachClient } from '../src/bootstrap/coach'
import { directorPrompt, resolveTurns } from '../src/domain/coach/director'
import { scenes } from './coach-branches'

async function run() {
  const live = process.argv.includes('--live')
  const dir = live ? '.coach-local/director-' + Date.now() : 'tests/fixtures/coach-director'
  if (live) mkdirSync(dir, { recursive: true })
  process.env.COACH_MODEL = 'deepseek-flash'
  process.env.DEEPSEEK_BASE_URL = 'https://api.deepseek.com'
  const client = live ? createCoachClient() : undefined
  let prior: ReturnType<typeof resolveTurns> = []
  for (const phase of ['sparse', 'detail', 'confirm']) {
    const inputs = scenes.map(([role, a, b, sparse, detail], id) => ({
      id, role, goals: [a,b], prior: phase === 'confirm' ? prior[id].line : '',
      priorAction: phase === 'confirm' ? prior[id].action : undefined,
      learner: phase === 'confirm' ? 'Yes, that is exactly right.' : (phase === 'detail') === (id % 2 === 0) ? detail : sparse,
    }))
    const content = JSON.stringify(inputs.map(t => [t.id,t.role,...t.goals,t.prior,t.learner]))
    if (Buffer.byteLength(content + directorPrompt) > 10000) throw new Error('Budget')
    const file = dir + '/' + phase + '.json'
    let raw: string
    if (client) {
      const result = await client.chat({ messages: [{ role: 'system', content: directorPrompt },
        { role: 'user', content }], maxTokens: 2100, temperature: 0, totalBudgetMs: 60000 })
      console.log(phase, result.meta.usage)
      raw = result.content
      writeFileSync(file, raw, { flag: 'wx' })
    } else raw = readFileSync(file, 'utf8')
    const steps = resolveTurns(inputs, raw)
    if (!prior.length) prior = steps
    else if (phase === 'detail') prior = steps.map((step,i) => i % 2 ? prior[i] : step)
    const misses = steps.filter((step,i) => {
      if (phase === 'confirm') return step.action !== 'close'
      const detailed = (phase === 'detail') === (i % 2 === 0)
      return step.mask !== (detailed ? 3 : 0)
    })
    console.log(phase, steps.length - misses.length, misses)
  }
}
run().catch(error => { console.error(error.code ?? error.name, error.message?.slice(0,80)); process.exitCode = 1 })
