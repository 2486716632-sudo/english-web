import { assessPractice } from './assessment'
import { SEED_SCENARIOS } from './scenarios'

type Line = { role: 'user' | 'ai'; text: string }
type Action = 'continue' | 'background' | 'phrase' | 'frame' | 'followup' | 'finish' | 'choice'
export interface Decision {
  turn: number
  target: number
  action: Action
  candidate: Action
  stalls: number
  applied: boolean
  waitRequested?: boolean
  card?: string
  backgroundCoveredByRole?: boolean
  instruction?: string
  outcome?: 'progress' | 'no progress' | 'cancelled' | 'asked again'
  askedGoal?: number
  answerToQuestion?: 'progress' | 'no progress'
  proposal?: 'accepted' | 'rejected'
}

const questions = new Map([
  ['restaurant-standoff', ['How does the steak differ from what you ordered?', 'What would you like me to do about it?', 'Would that solution work for you?']],
  ['racecar-engine', ['Which part and what discrepancy are we talking about?', 'What would you recheck, and why?', 'How will we verify the next step?']],
  ['ai-agent-audit', ['Where did the invalid call get through?', 'How would you validate the handoff?', 'Which change would you test first, and how?']],
])

export function followupQuestion(id: string, goal: number) {
  return questions.get(id)?.[goal - 1]
}

const resources = new Map([
  ['restaurant-standoff', [
    ['medium-rare · well-done', 'I ordered ___, but this is ___.'],
    ['a replacement · a refund', 'Could you ___, please?'],
    ['accept · clarify', 'That works for me if ___.'],
  ]],
  ['racecar-engine', [
    ['main bearing · discrepancy', 'The ___ is ___ off the drawing.'],
    ['remeasure · rule out', 'I would remeasure ___ to rule out ___.'],
    ['verify · tolerance', 'Let’s ___ and verify ___.'],
  ]],
  ['ai-agent-audit', [
    ['planner · executor', 'The planner ___ and the executor ___.'],
    ['validate · reject', 'Validate ___ and reject ___.'],
    ['test input · expected result', 'First ___, then test ___ and expect ___.'],
  ]],
])

export function decide(id: string, lines: Line[], enabled: boolean, previous?: Decision): Decision | undefined {
  const scene = SEED_SCENARIOS.find(s => s.id === id)
  const material = resources.get(id)
  if (!scene?.rubric || !material || lines.at(-1)?.role !== 'user') return
  const turn = lines.length / 2
  const text = lines.at(-1)!.text.toLowerCase().replaceAll('’', "'")
  const { evidence, outcome } = assessPractice(scene, lines)
  const open = evidence.findIndex(item => !item)
  const progress = evidence.some(item => item?.turn === turn)
  const prior = previous?.turn === turn - 1 && previous.applied ? previous : undefined
  const closing = /\b(?:goodbye|bye|end (?:the |this )?(?:practice|session)|let's stop)\b/.test(text)
  const wait = /\b(?:(?:don't|do not) (?:give me (?:a |any )?hints?|help me|tell me)|no hints?|let me (?:think|try)|give me (?:a second|a moment) to think)\b/.test(text)
  const phrasing = /\b(?:how (?:can|do|should) i (?:ask|say|phrase|express|word|describe|explain|tell)|help me (?:ask|say|phrase|express)|don't know how to (?:say|phrase|express|ask)|what should i say|i'm stuck)\b/.test(text)
  const wordSearch = /\b(?:(?:cannot|can't|couldn't) find (?:the |the right )?words|how would (?:you|a native speaker) (?:say|phrase|express))\b/.test(text)
  const asking = !wait && (phrasing || wordSearch)
  const knowledge = !wait && /\b(?:what (?:exactly )?(?:is|are|does)|(?:can|could|would) you explain|please explain|don't understand|what [^.!?]{1,65} means?)\b/.test(text)
  const background = !knowledge ? undefined :
    id === 'restaurant-standoff' && /medium[ -]rare/.test(text) ? 'Medium-rare describes a warm red center. Well-done describes meat cooked through.'
    : id === 'racecar-engine' && /calibrated gauge/.test(text) ? 'A calibrated gauge has been compared with a reference standard. Calibration alone does not confirm this reading.'
    : id === 'ai-agent-audit' && /allowlist/.test(text) ? 'An allowlist names the tools that may be used.' : undefined
  const remedy = id === 'restaurant-standoff' && /refund|replac|money back/.test(text)
  const target = background ? (id === 'restaurant-standoff' ? 1 : 2) : remedy && !evidence[1] ? 2 : open + 1
  const stalled = prior && ['background', 'phrase', 'frame', 'followup'].includes(prior.action)
  const missed = prior?.askedGoal || (stalled && prior.action !== 'followup')
  const stalls = progress || wait ? 0 : (prior?.stalls ?? 0) + (missed ? 1 : 0)
  const distracted = id !== 'restaurant-standoff' && /\b(?:dinner|football|weekend|weather|movies?)\b/.test(text) && !progress && !remedy
  let candidate: Action = 'continue'
  if (closing || outcome === 'achieved') candidate = 'finish'
  else if (background) candidate = 'background'
  else if (asking) candidate = prior?.action === 'phrase' && prior.target === target ? 'frame' : 'phrase'
  else if (!wait && distracted) candidate = 'followup'
  const action = !enabled ? 'continue' : candidate === 'finish' ? candidate :
    stalls >= 2 ? 'choice' : prior?.action === candidate && candidate !== 'continue' ? 'continue' : candidate
  const result: Decision = { turn, target, action, candidate, stalls, applied: enabled }
  if (prior?.askedGoal) result.answerToQuestion = evidence[prior.askedGoal - 1]?.turn === turn ? 'progress' : 'no progress'
  if (stalled) {
    const resolved = evidence[prior.target - 1]?.turn === turn
    const cancel = wait || closing || remedy || asking || knowledge || progress
    if (prior.action === 'followup' && !cancel && prior.target > 0 && prior.target <= scene.goals.length) {
      result.askedGoal = prior.target
      result.instruction = 'Ask one short in-character question about this unresolved goal: ' + scene.goals[prior.target - 1].text
    }
    result.outcome = resolved ? 'progress' : prior.action === 'followup' && cancel ? 'cancelled'
      : asking || knowledge ? 'asked again' : 'no progress'
  }
  if (wait && !closing) result.waitRequested = true
  if (result.askedGoal) result.action = 'continue'
  if (action === 'background') result.card = background
  if (action === 'phrase' || action === 'frame') result.card = material[target - 1][action === 'phrase' ? 0 : 1]
  return result
}

// A suggestion can schedule a question only for the current unresolved goal.
// No model-authored instruction, card or tool invocation crosses this boundary.
export function consider(plan: Decision | undefined, proposal: unknown) {
  if (!plan || proposal == null) return plan
  const item = proposal as Record<string, unknown>
  if (plan.waitRequested || typeof item !== 'object' || Object.keys(item).length !== 3 || item.action !== 'followup' ||
      item.reason !== 'missing' || item.goal !== plan.target || !plan.target ||
      plan.candidate !== 'continue' || plan.action !== 'continue' || plan.instruction || plan.outcome ||
      plan.stalls >= 2) return { ...plan, proposal: 'rejected' as const }
  return { ...plan, candidate: 'followup' as const, action: plan.applied ? 'followup' as const : plan.action,
    proposal: 'accepted' as const }
}

const contradictoryAdmission = /\b(?:does not|doesn't|cannot|can't|won't|never)\s+(?:be\s+)?(?:block\w*|reject\w*|prevent\w*|den(?:y|ied)|stop\w*)\b/

// Evaluate related statements together so clause order and punctuation can vary.
function explainsToolAdmission(sentences: string[]) {
  const term = /\ballow[- ]?list\b/
  const tool = /\b(?:tools?|functions?|endpoints?|calls?|executors?|execution)\b/
  const allowed = /\b(?:approv\w*|permitt\w*|authoriz\w*|allow(?:ed)?|recogniz\w*|listed|registered|may (?:run|execute)|on (?:the|that) (?:list|roster))\b/
  const proceeds = /\b(?:runs?|execute[sd]?|invok\w*|go(?:es)? through|pass(?:es|ed)?(?: through)?|reach(?:es)? (?:execution|the executor)|proceed[s]?|admitt\w*)\b/
  const outside = /\b(?:unknown|unfamiliar|unrecognized|unregistered|unlisted|unapproved|unauthorized|not on (?:the|that) (?:list|roster)|off[- ]list|anything else|everything else|the rest)\b/
  const blocked = /\b(?:reject\w*|block\w*|den(?:y|ies|ied)|refus\w*|discard\w*|(?:never|cannot|can't|won't) (?:run|execute|reach|proceed|pass))\b/
  const conditional = /\b(?:only|must|unless|otherwise|in contrast)\b/
  const uncertain = /\b(?:might|maybe|perhaps|not sure|may or may not|supposedly)\b/
  for (let index = 0; index < sentences.length; index++) {
    const window = sentences.slice(index, index + 3)
    const context = window.join(' ')
    if (!term.test(context) || !tool.test(context) || window.some(line => uncertain.test(line) || contradictoryAdmission.test(line))) continue
    const admitsListed = window.some(line => allowed.test(line) && proceeds.test(line) && !outside.test(line))
    const excludesOthers = window.some(line => outside.test(line) && blocked.test(line))
    if ((admitsListed && excludesOthers) ||
        window.some(line => term.test(line) && allowed.test(line) && proceeds.test(line) && !outside.test(line) && conditional.test(line))) return true
  }
  return false
}

function explainsAllowlistAcrossSentences(text: string) {
  const sentences = text.split(/(?<=[.!?])\s+/)
  const definition = /\ballowlist is (?:just )?(?:a|an|the) (?:explicit )?list of (?:what(?:'s| is) (?:permitted|allowed|approved)|(?:things|items) (?:you|we) (?:explicitly )?(?:permit|allow|approve))\b/
  const example = /^(?:in (?:your|this) case,\s*)?(?:it'd be|it would be|it is|it's|that means)\s+(?:a|the) (?:list|set) of (?:valid |permitted |allowed |approved )?(?:tools?|function names?|tool names?|functions?|calls?|endpoints?)\b/
  const handoff = /^in (?:your|this|the) (?:tool )?handoff,\s*[^.!?]{0,100}\b(?:only (?:execute|run|call|invoke)|(?:execute|run|call|invoke) only)\b[^.!?]{0,100}\b(?:pre-approved|approved|permitted|allowed)\b[^.!?]{0,60}\b(?:list|schema)\b/
  const blocksUnregisteredCalls = /^(?:it|that|the allowlist) (?:stops?|blocks?|prevents?|rejects?)\s+(?:an? |any |all )?(?:unregistered|unlisted|unauthorized|unapproved) (?:tool|function) calls?\b/
  const permitsListedTools = /\ballowlist means only (?:tool|function) names? (?:on|in) (?:the|an?) (?:approved|permitted|authorized) (?:list|set) (?:get passed through|can (?:run|execute|be called)|are (?:allowed|executed|passed through))\b/
  const rejectsUnlistedTools = /^(?:anything|tools?|calls?|names?) not (?:on|in) (?:the|that) (?:list|set)\b[^.!?]{0,110}\b(?:gets? rejected|is rejected|are rejected|never (?:runs?|executes?|reaches?))\b/
  return sentences.some((sentence, index) => {
    const next = sentences[index + 1] ?? ''
    if (permitsListedTools.test(sentence) && rejectsUnlistedTools.test(next)) return true
    if (definition.test(sentence)) return example.test(next) || handoff.test(next)
    return /\ballowlist\b/.test(sentence) && blocksUnregisteredCalls.test(next)
  })
}

export function reconcileBackground(id: string, plan: Decision | undefined, reply: string) {
  if (plan?.action !== 'background') return plan
  const normalized = reply.toLowerCase().replaceAll("’", "'")
  if (id === 'ai-agent-audit' && contradictoryAdmission.test(normalized)) return plan
  const text = reply.toLowerCase().replaceAll('’', "'").split(/(?<=[.!?])\s+/)
    .filter(sentence => !/\?|\b(?:not sure|does not mean|doesn't mean|might mean|perhaps)\b/.test(sentence))
    .join(' ')
  // Keep the card when a reply merely repeats the term or gives uncertain advice.
  const covers = id === 'restaurant-standoff'
    ? /medium[ -]rare[^.!?]{0,120}(?:pink|red)[^.!?]{0,48}(?:cent(?:er|re)|inside|middle)/.test(text)
    : id === 'ai-agent-audit'
      ? /allowlist[^.!?]{0,120}(?:permitted|allowed|authorized|approved)[^.!?]{0,60}(?:tools?|functions?|calls?|endpoints?|items?)/.test(text)
        || explainsAllowlistAcrossSentences(text)
        || explainsToolAdmission(normalized.split(/(?<=[.!?;])\s+/).map(line => line.endsWith("?") ? "" : line))
      : id === 'racecar-engine' &&
        /(?:gauge|calibrat)[^.!?]{0,120}(?:compar|check|verif)[^.!?]{0,80}(?:reference|standard)/.test(text)
  if (!covers) return plan
  return { ...plan, card: undefined, action: 'continue' as const, backgroundCoveredByRole: true }
}
