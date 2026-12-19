import { SEED_SCENARIOS } from '../../src/domain/coach/scenarios'
import { change, type Journal, type Summary } from '../../src/domain/coach/memory'
import { expect, test, type Page } from '@playwright/test'

const preview = new URL(process.env.COACH_PREVIEW_URL ?? 'http://127.0.0.1:39174')
if (!['127.0.0.1', 'localhost', '[::1]'].includes(preview.hostname)) {
  throw new Error('Coach browser tests require a loopback preview.')
}
test.use({ baseURL: preview.origin, channel: 'msedge' })

type Transcript = [text: string, final: boolean]

interface SpeechRun {
  stopCount: number
  aborted: boolean
  result(index: number, ...segments: Transcript[]): void
  error(code: string): void
  end(): void
}

declare global {
  interface Window {
    coachSpeechRuns: SpeechRun[]
  }
}

test.beforeEach(async ({ page }) => {
  await page.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const allowed = url.origin === preview.origin && (!url.pathname.startsWith('/api/') ||
      (url.pathname === '/api/coach' && request.postDataJSON()?.demo === true))
    if (allowed) await route.continue()
    else await route.abort()
  })
  await page.addInitScript(() => {
    window.speechSynthesis.speak = () => {}
    window.coachSpeechRuns = []
    class Recognition implements SpeechRun {
      onresult?: (event: unknown) => void
      onerror?: (event: { error: string }) => void
      onend?: () => void
      stopCount = 0
      aborted = false

      start() { window.coachSpeechRuns.push(this) }
      stop() { this.stopCount++ }
      abort() { this.aborted = true }
      result(resultIndex: number, ...segments: Transcript[]) {
        const results = segments.map(([transcript, isFinal]) =>
          Object.assign([{ transcript }], { isFinal }))
        this.onresult?.({ resultIndex, results })
      }
      error(error: string) { this.onerror?.({ error }) }
      end() { this.onend?.() }
    }
    Object.defineProperty(window, 'SpeechRecognition', { value: Recognition })
  })
})

async function startPractice(page: Page, demo: string) {
  await page.goto(`/coach?demo=${demo}`)
  await page.getByRole('button', { name: 'Start Immersive Training' }).click()
}

async function sendText(page: Page, text: string) {
  await page.getByPlaceholder('Type a message or click mic to speak...').fill(text)
  await page.getByRole('button', { name: 'Send message' }).click()
}

async function showResults(page: Page) {
  await page.getByRole('button', { name: 'End Session' }).click()
  await page.getByRole('button', { name: 'View Results' }).click()
  await expect(page.getByRole('heading', { name: 'Practice ended' })).toBeVisible()
}

test('voice keeps final segments and draft across a failed capture and a failed reply', async ({ page }) => {
  const submitted: string[] = []
  await page.route('**/api/coach', async route => {
    const body = route.request().postDataJSON()
    expect(body.demo).toBe(true)
    submitted.push(body.messages.at(-1).text)
    if (submitted.length === 1) await route.fulfill({ status: 503 })
    else await route.fallback()
  })
  await startPractice(page, '1')
  const input = page.locator('footer input')
  const startVoice = page.getByRole('button', { name: 'Start voice input' })
  const stopVoice = page.getByRole('button', { name: 'Stop recording and send' })

  await input.fill('From the drawing,')
  await startVoice.click()
  await page.evaluate(() => {
    const voice = window.coachSpeechRuns[0]
    voice.result(0, ['the main bearing', true], ['unconfirmed words', false])
    voice.error('network')
  })
  await expect(page.locator('footer').getByRole('alert')).toHaveText(/Voice input was interrupted/)
  await expect(input).toHaveValue('From the drawing, the main bearing')

  await startVoice.click()
  await page.evaluate(() => {
    window.coachSpeechRuns[0].end()
    window.coachSpeechRuns[1].result(0, ['is off', true], ['by seven', false])
  })
  await expect(input).toHaveValue('From the drawing, the main bearing is off by seven')
  await stopVoice.click()
  await expect(stopVoice).toBeDisabled()
  await expect(page.getByText('Finishing transcription…')).toBeVisible()
  await page.evaluate(() => {
    const voice = window.coachSpeechRuns[1]
    voice.result(1, ['is off', true], ['by two microns.', true])
    voice.end()
    voice.end()
  })
  const complete = 'From the drawing, the main bearing is off by two microns.'
  await expect(page.locator('footer').getByRole('alert')).toHaveText(/Reply unavailable/)
  await expect(input).toHaveValue(complete)
  expect(submitted).toEqual([complete])
  expect(await page.evaluate(() => window.coachSpeechRuns[1].stopCount)).toBe(1)
  await page.getByRole('button', { name: 'Send message' }).click()
  await expect(page.getByText('What would you check first, and why?')).toBeVisible()
  expect(submitted).toEqual([complete, complete])

  const hints = page.getByRole('button', { name: /Reply Hints/ })
  await hints.click()
  await hints.click()
  await hints.click()
  await page.getByText(/I would remeasure the bearing with a calibrated gauge/).click()
  await page.getByRole('button', { name: 'Send message' }).click()
  await expect(page.getByText(/Feedback unavailable for this turn/)).toBeVisible()
  await sendText(page, 'Let’s remeasure it twice and check that both readings are within the drawing tolerance.')
  await showResults(page)
  await expect(page.getByText('Hint access 1/1 (100%)')).toBeVisible()
  await expect(page.getByText('Hint selection 1/1 (100%)')).toBeVisible()
  await expect(page.getByText('Hint coverage 1/3 (33%)')).toBeVisible()
  const outcome = page.getByRole('combobox', { name: /Task outcome/ })
  await expect(outcome).toHaveValue('not-assessed')
  await expect(page.getByText('Rule-based estimate · Achieved')).toBeVisible()
  await expect(page.getByText(/Highest hint use: Selected wording/)).toBeVisible()
  await outcome.selectOption('partial')
  await expect(page.getByText(/Review needed/)).toBeVisible()
  await outcome.selectOption('achieved')
  await expect(page.getByText(/Review needed/)).toHaveCount(0)
  await expect(outcome).toHaveValue('achieved')
})

test('narrow daily practice keeps a silent draft and shows the restaurant rubric', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await startPractice(page, 'daily')
  const draft = 'I ordered medium-rare, but this steak is well-done.'
  const input = page.locator('footer input')
  await input.fill(draft)
  await page.getByRole('button', { name: 'Start voice input' }).click()
  await page.getByRole('button', { name: 'Stop recording and send' }).click()
  await page.evaluate(() => window.coachSpeechRuns[0].end())
  await expect(page.locator('footer').getByRole('alert')).toHaveText(/No speech was transcribed/)
  await expect(input).toHaveValue(draft)
  await page.getByRole('button', { name: 'Start voice input' }).click()
  await page.evaluate(() => window.coachSpeechRuns[1].result(0, ['Please', true], ['check', false]))
  await page.getByRole('button', { name: 'Stop recording and send' }).click()
  await page.evaluate(() => window.coachSpeechRuns[1].end())
  await expect(page.locator('footer').getByRole('alert')).toHaveText(/Transcription was incomplete/)
  await expect(input).toHaveValue(draft + ' Please')
  await input.fill(draft)
  await page.getByRole('button', { name: 'Send message' }).click()
  await expect(page.getByText(/What would make this meal right for you/)).toBeVisible()
  await expect(page.getByRole('button', { name: /Reply Hints/ })).toBeHidden()
  await sendText(page, 'Could you replace it with a medium-rare steak, please?')
  await expect(page.getByText(/I can bring you a new ribeye/)).toBeVisible()
  await sendText(page, 'Yes, a medium-rare replacement would be great. Thank you.')
  await showResults(page)
  await expect(page.getByText('Hint coverage 0/3 (0%)')).toBeVisible()
  await expect(page.getByText('Rule-based estimate · Achieved')).toBeVisible()
  await expect(page.locator('blockquote')).toHaveCount(3)
  await expect(page.locator('blockquote').last()).toContainText('Turn 3 · “Yes, a medium-rare replacement')
  await expect(page.getByText(/During practice · No speech · Incomplete transcription · Feedback unavailable/)).toBeVisible()
  await expect(page.getByText(/both sides knew what would happen/)).toBeVisible()
  await expect(page.getByText(/Preset difficulty: intermediate/)).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('coach_practiced_tags'))).toBeNull()
})

test('back aborts voice capture and drops late results before a new practice', async ({ page }) => {
  await startPractice(page, 'ai')
  await page.getByRole('button', { name: 'Start voice input' }).click()
  await page.getByRole('button', { name: 'Back' }).click()
  expect(await page.evaluate(() => window.coachSpeechRuns[0].aborted)).toBe(true)
  await page.getByRole('button', { name: 'Start Immersive Training' }).click()
  await page.evaluate(() => {
    const voice = window.coachSpeechRuns[0]
    voice.result(0, ['Old voice draft', true])
    voice.end()
  })
  await expect(page.locator('footer input')).toHaveValue('')
  await sendText(page, 'A planner proposed a call that the executor accepted without checking it.')
  await expect(page.getByText(/validate before handing off/)).toBeVisible()
  await sendText(page, 'Check names against an allowlist and reject unknown calls.')
  await expect(page.getByText(/Which change would you ship first/)).toBeVisible()
  await sendText(page, 'Ship the allowlist first. Feed it an unknown name and verify nothing executes.')
  await showResults(page)
  await expect(page.getByText(/test input and expected result/)).toBeVisible()
})

test('ordinary practice retrieves a lost response and stops at the limit', async ({ page }) => {
  const bodies: string[] = []
  await page.route('**/api/coach', async route => {
    if (route.request().method() === 'DELETE') return route.fulfill({ status: 204 })
    bodies.push(route.request().postData()!)
    if (bodies.length === 1) return route.abort()
    await route.fulfill({ json: { aiReply: 'Thanks for clarifying.', stopped: true, isFinished: true } })
  })
  await page.goto('/coach')
  await page.getByRole('button', { name: 'Start Immersive Training' }).click()
  await sendText(page, 'Can we check this together?')
  await expect(page.getByText(/Connection interrupted/)).toBeVisible()
  const send = page.getByRole('button', { name: 'Send message' })
  await send.click()
  await expect(page.getByText('Practice limit reached.')).toBeVisible()
  expect(JSON.parse(bodies[1])).toEqual({ ...JSON.parse(bodies[0]), replayOnly: true })
  await expect(send).toBeDisabled()
  await page.getByRole('button', { name: 'View Results' }).click()
  await expect(page.getByRole('heading', { name: 'Practice ended' })).toBeVisible()
})

test('teaching notes stay separate, clear on failure and retain earlier hint access on rotation', async ({ page }) => {
  let turn = 0
  await page.route('**/api/coach', async route => {
    if (route.request().method() === 'DELETE') return route.fulfill({ status: 204 })
    turn++
    await route.fulfill({ json: turn === 1 ? {
      aiReply: 'Which samples?', feedbackStatus: 'available',
      nextHints: { pillars: [], vocabulary: ['test samples'] },
      corrections: {
        original: 'He have samples.', optimized: 'He has samples.', hasError: true,
        auditDetails: [{ type: 'Grammar', wrong: 'have', correct: 'has', why: '主谓一致' }],
        nativeUpgrade: { expression: 'He has some samples.', why: '可选表达' },
      },
    } : { aiReply: 'Thanks for explaining.', feedbackStatus: 'unavailable', isFinished: true } })
  })
  await page.goto('/coach')
  await page.getByRole('button', { name: 'Start Immersive Training' }).click()
  await sendText(page, 'He have samples.')
  await page.getByText('Corrections & Suggestions').click()
  await expect(page.getByText('He has samples.', { exact: true })).toBeVisible()
  await expect(page.getByText('Optional phrasing')).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await sendText(page, 'Lab samples.')
  await expect(page.getByText('Thanks for explaining.')).toBeVisible()
  await expect(page.getByText('He has samples.', { exact: true })).toHaveCount(0)
  await showResults(page)
  await expect(page.getByText('Hint coverage 1/2 (50%)')).toBeVisible()
  await expect(page.getByText('Hint selection 0/1 (0%)')).toBeVisible()
})

test('adaptive trial shows public background and records subsequent learner progress', async ({ page }) => {
  await startPractice(page, 'daily&agent=1')
  await sendText(page, 'What does medium-rare mean?')
  await expect(page.getByText(/Medium-rare describes a warm red center/)).toBeVisible()
  await sendText(page, 'I ordered medium-rare, but the steak is well-done.')
  await expect(page.getByText(/Medium-rare describes a warm red center/)).toHaveCount(0)
  await expect(page.getByText(/I can bring you a new ribeye/)).toBeVisible()
  await sendText(page, 'How can I ask for a replacement?')
  await expect(page.getByText('Key words · Goal 2')).toBeVisible()
  await showResults(page)
  await page.getByText('Coaching history').click()
  await expect(page.getByText('Turn 1 · background · Goal 1 → progress')).toBeVisible()
  await expect(page.getByText('Turn 3 · phrase · Goal 2 → not observed')).toBeVisible()
})

test('AI handoff displays its fallback card and replaces a pending question only for that turn', async ({ page }) => {
  await startPractice(page, 'ai&agent=1')
  await sendText(page, 'What is an allowlist?')
  await expect(page.getByText('An allowlist names the tools that may be used.')).toBeVisible()
  await sendText(page, 'What about football this weekend?')
  await expect(page.getByText('Which change would you ship first, and how would you test that it works?')).toBeVisible()
  await expect(page.getByText('An allowlist names the tools that may be used.')).toHaveCount(0)
  await sendText(page, 'I mean, I am unsure.')
  await expect(page.getByText('Where did the invalid call get through?')).toBeVisible()
  await showResults(page)
  await page.getByText('Coaching history').click()
  await expect(page.getByText(/Prompted for goal 1/)).toBeVisible()
})

test('AI handoff cancels a pending question when the learner explains the missing check', async ({ page }) => {
  await startPractice(page, 'ai&agent=1')
  await sendText(page, 'What about football this weekend?')
  await expect(page.getByText('What would you validate before handing off a proposed tool call?')).toBeVisible()
  await sendText(page, 'The planner proposed a fake call and the executor accepted it without checking.')
  await expect(page.getByText('Which change would you ship first, and how would you test that it works?')).toBeVisible()
  await expect(page.getByText('Where did the invalid call get through?')).toHaveCount(0)
  await sendText(page, 'Validate the tool name against the allowlist and reject unknown names.')
  await showResults(page)
  await page.getByText('Coaching history').click()
  await expect(page.getByText('Turn 1 · followup · Goal 1 → progress')).toBeVisible()
})

test('local summaries survive a failed save, support review and recalculate after deletion', async ({ page }) => {
  const row: Summary = {
    id: 'initial', scene: 'restaurant-standoff', at: 1, level: 'intermediate',
    strategy: 'workflow-v1', version: 'v1', outcome: 'achieved', self: 'achieved',
    goals: [true, true, true], total: 4, available: 3, opened: 0, selected: 0, automatic: 0,
    sentences: 0, failures: 0, empty: 0, compact: 0, interrupted: false, incidents: [],
    background: 'Experienced', obstacle: 'None', familiarity: 'Practiced before',
  }
  const journal: Journal = { revision: '', choices: [], rows: [row, { ...row, id: 'previous' }] }
  let attempts = 0
  await page.route('**/api/coach', async route => {
    const method = route.request().method()
    if (method === 'POST') return route.fulfill({ json: {
      aiReply: 'All settled.', summaryId: 'practice', feedbackStatus: 'available',
    } })
    if (method === 'DELETE') return route.fulfill({ status: 204 })
    if (method === 'PATCH') {
      const command = route.request().postDataJSON()
      if (command.action === 'save') {
        expect(JSON.stringify(command)).not.toContain('PRIVATE')
        if (++attempts === 1) return route.fulfill({ status: 503 })
      }
      change(journal, command, { ...row, id: 'practice', at: 2 })
    }
    return route.fulfill({ json: journal })
  })
  page.on('dialog', dialog => dialog.accept())
  await page.goto('/coach')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Practice history').click()
  await button('Practice this scenario').click()
  await page.getByRole('button', { name: 'Start Immersive Training' }).click()
  await sendText(page, 'PRIVATE')
  await showResults(page)
  expect(attempts).toBe(0)
  await page.getByRole('combobox', { name: /Task outcome/ }).selectOption('achieved')
  await page.getByText(/Practice context/).click()
  await page.getByLabel('Topic knowledge', { exact: false }).first().selectOption('Experienced')
  await page.getByLabel(/Scenario familiarity/).selectOption('Practiced before')
  await page.getByLabel(/Main difficulty/).selectOption('None')
  await button('Save practice summary').click()
  await expect(page.getByText(/Save failed/)).toBeVisible()
  await button('Save practice summary').click()
  await expect(page.getByText(/Saved locally/)).toBeVisible()
  await button('Practice This Scenario Again').click()
  await button('Practice history').click()
  await button('Add one constraint').click()
  await button('Undo').click()
  await expect(page.getByText('You dismissed this suggestion.')).toBeVisible()
  await page.locator('dialog summary').first().click()
  await page.locator('dialog select[name=self]').first().selectOption('partial')
  await button('Update review').click()
  await expect(page.getByText(/conflicting evidence/)).toBeVisible()
  await page.locator('dialog summary').first().click()
  await button('Delete').click()
  await expect(page.getByText(/2 saved/)).toBeVisible()
  await button('Clear all history').click()
  await expect(page.getByText(/No saved practices/)).toBeVisible()
})

test('empty local history offers the three assessed scenarios on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/api/coach', route => route.fulfill({ json: { revision: '', rows: [], choices: [] } }))
  await page.goto('/coach')
  await page.getByRole('button', { name: 'Practice history' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: 'Choose scenario' })).toHaveCount(3)
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  await dialog.getByRole('button', { name: 'Choose scenario' }).first().click()
  await expect(page.getByRole('heading', { name: /Tolerance Showdown/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Start Immersive Training/ })).toBeEnabled()
})

test('generated role updates an estimated goal and reopens it after correction', async ({ page }) => {
  await page.route('**/api/scene/generate', async route => {
    expect(route.request().postDataJSON().agent).toBe(true)
    await route.fulfill({ json: { ...SEED_SCENARIOS[0], id: 'generated-sample', mode: 'technical', rubric: undefined } })
  })
  let turn = 0
  await page.route('**/api/coach', async route => {
    if (route.request().method() === 'DELETE') return route.fulfill({ status: 204 })
    turn++
    await route.fulfill({ json: { aiReply: 'What would you test next?', feedbackStatus: 'available',
      nextHints: { pillars: [], vocabulary: [] },
      story: { result: turn === 1 ? 'partial' : 'undetermined' },
      goalProgress: [{ goal: 2, state: turn === 1 ? 'met' : 'reopened', turn }] } })
  })
  await page.goto('/coach?agent=1')
  const prompt = page.getByPlaceholder(/Describe any scenario/)
  await prompt.fill('Pump test')
  await prompt.press('Enter')
  await expect(page.getByText(/Role · technical/)).toBeVisible()
  await page.getByRole('button', { name: 'Start Immersive Training' }).click()
  await sendText(page, 'Check the pump.')
  await expect(page.getByText('AI estimate · Met · 1')).toBeVisible()
  await sendText(page, 'I withdraw that test.')
  await expect(page.getByText('AI estimate · Reopened · 2')).toBeVisible()
  await showResults(page)
  await expect(page.getByText(/Fictional scenario · undetermined/)).toBeVisible()
})

test('rehearsal uses repeated goal evidence and allows skipping or undoing the focus', async ({ page }) => {
  const journal: Journal = { revision: '', choices: [], rows: ['a','b','c'].map(id => ({
    id, scene: 'restaurant-standoff', at: 1, level: 'intermediate',
    strategy: 'agent-v1', version: 'v1/assessment-1', outcome: 'partial', self: 'partial',
    goals: [true, false, true], total: 4, available: 3, opened: 0, selected: 0, automatic: 0,
    sentences: 0, failures: 0, empty: 0, compact: 0, interrupted: false, incidents: [],
    background: 'Experienced', obstacle: 'Finding the words', familiarity: 'Practiced before',
  })) }
  await page.route('**/api/coach', async route => {
    if (route.request().method() === 'PATCH') change(journal, route.request().postDataJSON())
    await route.fulfill({ json: journal })
  })
  await page.goto('/coach?agent=1')
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await click('Practice history')
  await expect(page.getByText(/No matching evidence in 3/)).toBeVisible()
  await click('Repeat at the same level')
  await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible()
  await click('Practice this scenario')
  await expect(page.getByText(/Retry goal 2/).last()).toBeVisible()
  await click('Skip this time')
  await click('Practice history')
  await click('Undo')
  await expect(page.getByText(/You dismissed this suggestion/)).toBeVisible()
  await expect(page.getByText(/Retry goal 2/)).toHaveCount(0)
})
