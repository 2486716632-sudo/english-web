import { followupQuestion } from './agent'
import { trend, type Journal } from './memory'
import { SEED_SCENARIOS } from './scenarios'

const topicNotes: Record<string, string> = {
  'restaurant-standoff': 'Medium-rare has a warm red center. Well-done is cooked through.',
  'racecar-engine': 'A calibrated gauge has been compared with a standard. Compare the reading with the drawing tolerance.',
  'ai-agent-audit': 'An allowlist defines permitted tools. Check the name before execution.',
}

export function topicBrief(id: string) {
  return Object.hasOwn(topicNotes, id) ? topicNotes[id] : undefined
}

// Only saved assessment flags enter this lookup. Never send a journal to the model.
export function rehearsal(journal: Journal, id: string) {
  const scene = SEED_SCENARIOS.find(item => item.id === id && item.rubric)
  if (!scene?.rubric) return
  const result = trend(journal, id)
  const active = result.choice?.accepted ? result.choice : undefined
  const mode = active?.adjustment ?? result.suggestion
  if (mode !== 'repeat' && mode !== 'briefing') return
  const ids = active?.ids ?? result.ids
  const rows = journal.rows.filter(row => row.scene === id && ids.includes(row.id))
  if (rows.length !== ids.length || rows.length < 3 ||
      rows.some(row => row.version !== scene.rubric!.version + '/assessment-1' ||
        row.goals.length !== scene.goals.length)) return
  const index = scene.goals.findIndex((_, i) => rows.every(row => row.goals[i] === false))
  if (index < 0) return
  const goal = index + 1
  return { goal, count: rows.length, task: scene.goals[index].text,
    question: followupQuestion(id, goal), brief: mode === 'briefing' ? topicBrief(id) : undefined }
}
