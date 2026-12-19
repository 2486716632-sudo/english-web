type Speech = { role: 'ai' | 'user'; text: string }
const quantity = /\b(?:half|quarter|third|most|all|none|one|two|three|four|five|six|seven|eight|nine|ten|\d+(?:\.\d+)?)\b%?/gi
const asksAmount = /\b(?:how (?:much|many|often|long)|what (?:share|percentage|proportion|fraction|ratio))\b/i
const words = (s: string) => (s.toLowerCase().match(/[a-z]{4,}/g) ?? [])
  .filter(w => !/^(?:what|that|much|many|would|could|your|with|have|does|like|know|about|when|this|there|from|which|will|time|often|long|really)$/.test(w))
  .map(w => w.replace(/(?:ating|ation|ates|ated|ing|s)$/, ''))

// Rebuild from accepted turns so retries, revisions and discarded drafts cannot
// create phantom questions. Store the learner's words, never a generated answer.
export function questionState(messages: Speech[]) {
  const items: { question: string; evidence?: string }[] = []
  for (const [index, m] of messages.entries()) {
    for (const sentence of m.text.split(/(?<=[.!?])\s+/)) {
      if (m.role === 'ai') {
        if (sentence.endsWith('?') || asksAmount.test(sentence) && /\b(?:wonder|knowing|know|curious|tell me)\b/i.test(sentence))
          items.push({ question: sentence })
        continue
      }
      if (/\?$|\b(?:withdraw|retract|unsure|not sure|don't know|no idea)\b/i.test(sentence)) continue
      const terms = words(sentence)
      const latest = items.at(-1)
      if (latest && messages[index - 1]?.text.includes(latest.question) && !latest.evidence && asksAmount.test(latest.question) &&
          /^(?:about |roughly )?(?:half|a quarter|\d+%?)[.!]?$/i.test(sentence.trim())) {
        latest.evidence = sentence
        continue
      }
      const candidates = items.filter(q => words(q.question).some(w => terms.includes(w)) &&
        (!asksAmount.test(q.question) || sentence.match(quantity)))
      if (candidates.length === 1) candidates[0].evidence = sentence
    }
  }
  return items.slice(-4)
}

export function removeSelfAnswer(line: string, state: ReturnType<typeof questionState>) {
  const parts = line.split(/(?<=[.!?])\s+/)
  const kept = parts.filter(part => {
    if (part.endsWith('?') || /\b(?:if|suppose|propose|prefer|suggest|could we)\b/i.test(part)) return true
    const amounts = part.toLowerCase().match(quantity)
    if (!amounts) return true
    const terms = words(part)
    return !state.some(q => asksAmount.test(q.question) &&
      new Set(words(q.question).filter(w => terms.includes(w))).size >= 2 &&
      amounts.some(n => !q.evidence?.toLowerCase().match(quantity)?.includes(n)))
  })
  return kept.length === parts.length ? line : kept.join(' ')
}
