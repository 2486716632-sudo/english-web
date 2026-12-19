type Speech = { role: 'ai' | 'user'; text: string }

// Keep source clauses in order. A later offer may be a proposal to take over,
// so let the partner see the change rather than silently transferring ownership.
export function commitmentHistory(messages: Speech[]) {
  const events: { speaker: 'partner' | 'learner'; turn: number; quote: string }[] = []
  for (const [turn, message] of messages.entries()) {
    for (const clause of message.text.split(/(?<=[.!?;])\s+|,\s+(?=I\b)/i)) {
      if (clause.endsWith('?') || /^(?:if|suppose|imagine)\b/i.test(clause)) continue
      if (!/\bI(?:['’]ll| will| can| won['’]t| cannot| promise| withdraw| retract| take back| no longer| am going to)\b/i.test(clause)) continue
      if (clause.length > 180) continue
      events.push({ speaker: message.role === 'ai' ? 'partner' : 'learner', turn, quote: clause })
    }
  }
  return events.slice(-5)
}
