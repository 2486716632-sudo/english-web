import { NextRequest } from 'next/server'
import { POST as generate } from '../src/app/api/scene/generate/route'
import { POST as turn } from '../src/app/api/coach/route'

async function run() {
  if (!process.argv.includes('--live')) throw new Error('Requires --live')
  process.env.COACH_MODEL = 'deepseek-flash'
  process.env.DEEPSEEK_BASE_URL = 'https://api.deepseek.com'
  const send = globalThis.fetch
  let calls = 0
  let input = 0
  let output = 0
  globalThis.fetch = async (url, init) => {
    const body = String(init?.body)
    if (!String(url).startsWith('https://api.deepseek.com/') || ++calls > 5 ||
        Buffer.byteLength(body) > 6500 || JSON.parse(body).max_tokens > (calls === 1 ? 2048 : 1024)) throw new Error('Budget')
    const response = await send(url, init)
    const usage = (await response.clone().json()).usage
    input += usage.prompt_tokens
    output += usage.completion_tokens
    console.log({ calls, input, output })
    return response
  }
  const request = (data: unknown) => new NextRequest('http://localhost/api/coach', {
    method: 'POST', body: JSON.stringify(data),
  })
  const scene = await (await generate(request({
    agent: true, prompt: 'Chat with a friend after a first weekend pottery class. Casual, no transaction.',
  }))).json()
  console.log(scene.mode, scene.aiFirstLine, scene.goals)
  if (scene.mode !== 'social') throw new Error('Missing social plan')
  const messages = [{ id: crypto.randomUUID(), role: 'ai', text: scene.aiFirstLine }]
  const sessionId = crypto.randomUUID()
  for (const text of ['I made a little bowl. It came out crooked, but I love it.',
    'Actually, it was a mug. The handle fell off and everyone laughed.']) {
    messages.push({ id: crypto.randomUUID(), role: 'user', text })
    const data = await (await turn(request({ sessionId, messages, scenario: scene, agent: true }))).json()
    console.log(data.aiReply, data.feedbackStatus, data.nextHints?.pillars?.length)
    if (!data.aiReply || data.feedbackStatus !== 'available') throw new Error('Incomplete turn')
    messages.push({ id: crypto.randomUUID(), role: 'ai', text: data.aiReply })
  }
}
run().catch(() => { console.error('Probe stopped'); process.exitCode = 1 })
