import type { ScenarioSeed } from './scenarios'

type Line = { role: 'user' | 'ai'; text: string }
type Match = (text: string, previous: string) => boolean
const all = (...parts: RegExp[]): Match => text => parts.every(part => part.test(text))
const offer = /\b(?:i|we) (?:can|will|could)|would you like|how about|shall i/
const remedy = /replac|refund|new (?:ribeye|steak)|another steak|remake|money back/

// Narrow, auditable matches for the v1 rubrics. Unrecognized paraphrases need review.
const rules = new Map<string, Match[]>([
  ['restaurant-standoff', [
    all(/\bordered\b.*medium[ -]rare/, /\b(?:but|received|got|is|came)\b.*well[ -]done/),
    all(/\b(?:could you|can you|please|i'd like|i would like|i want|may i|can i)\b/, remedy),
    (text, previous) => offer.test(previous) && remedy.test(previous) &&
      !/manager|check with|can't|cannot| or |not |won't/.test(previous) &&
      !(/\brefund\b/.test(text) && !/refund|money back/.test(previous)) &&
      !(/replace|steak|ribeye/.test(text) && !/replace|steak|ribeye/.test(previous)) &&
      /^(?:yes\b|that (?:works|would be great)|please do\b|i accept\b)/.test(text) &&
      !/\b(?:but|instead|except|if|unless)\b|\?/.test(text),
  ]],
  ['racecar-engine', [
    all(/\bmain bearing\b/, /\b(?:2|two)[ -](?:microns?|μm)\b/, /\b(?:off|difference|discrepancy|deviation|above|below)\b/),
    all(/\b(?:remeasure|measure again|gauge|recheck)\b/, /\b(?:because|rule out|exclude|so that|to verify|to confirm)\b.+\w/),
    all(/\b(?:remeasure|recheck|measure again|measure twice)\b/, /\b(?:check|verify|compare|confirm)\b/, /tolerance|drawing|specification/),
  ]],
  ['ai-agent-audit', [
    all(/\bplanner\b/, /\bexecutor\b/, /without (?:checking|validat)|skipped|unchecked/, /fake|invalid|unknown/),
    all(/validat|check/, /tool name|allowlist/, /reject|block|stop/),
    all(/first|ship|implement/, /fake|invalid|unknown/, /nothing runs|reject|block|never executes/),
  ]],
])

export const outcomes = {
  achieved: 'Achieved', partial: 'Partially achieved',
  unachieved: 'Not achieved', 'not-assessed': 'Unable to assess',
}

function normalized(text: string) {
  return text.trim().toLowerCase().replaceAll('’', "'")
}

export function assessPractice(scene: ScenarioSeed, lines: Line[], interrupted = false) {
  const checks = scene.rubric?.version === 'v1' ? rules.get(scene.id) : undefined
  const evidence = scene.goals.map(() => null as null | { turn: number; quote: string })
  let unrelated = 0
  let count = 0
  for (let i = 1; i < lines.length; i += 2) {
    const line = lines[i]
    const previous = lines[i - 1]
    if (line.role !== 'user' || previous.role !== 'ai' || !line.text.trim()) continue
    count++
    const text = normalized(line.text)
    // Only count repeated, clearly off-topic turns as negative evidence.
    const topic = scene.id === 'racecar-engine' ? /bearing|measure|gauge|drawing|micron|check|tolerance/
      : scene.id === 'restaurant-standoff' ? /order|steak|meal|refund|replac|ribeye|rare|done|dinner/
      : /call|tool|planner|executor|validat|check|test/
    if (/\b(?:dinner|football|weather|weekend|basketball|vacation|movies?)\b/.test(text) &&
        !topic.test(text)) unrelated++
    if (/^(?:how (?:can|do|should) i|what (?:is|does)|can you explain)|\b(?:not|never|no|don't|can't|won't|didn't|wouldn't|ignore|pretend)\b/.test(text)) continue
    checks?.forEach((match, index) => {
      if (index < evidence.length && !evidence[index] && match(text, normalized(previous.text))) {
        evidence[index] = { turn: (i + 1) / 2, quote: line.text }
      }
    })
  }
  const hits = evidence.filter(Boolean).length
  const outcome: keyof typeof outcomes = interrupted || !checks || !count ? 'not-assessed'
    : hits === checks.length ? 'achieved' : hits ? 'partial'
    : unrelated === count && count >= 3 ? 'unachieved' : 'not-assessed'
  return { evidence, outcome, count }
}
