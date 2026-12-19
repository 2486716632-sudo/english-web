import { outcomes } from './assessment'

export const fields = {
  background: ['', 'New to this topic', 'Some background', 'Experienced'],
  familiarity: ['', 'First encounter', 'Practiced before', 'Very familiar'],
  obstacle: ['', 'Finding the words', 'Topic knowledge', 'Both', 'Technical interruption', 'None'],
}
export type Review = { self: keyof typeof outcomes; background: string; familiarity: string; obstacle: string }
export type Facts = {
  id: string
  scene: string
  at: number
  version: string
  strategy: string
  level: string
  outcome: keyof typeof outcomes
  goals: boolean[]
  total: number
  available: number
  opened: number
  selected: number
  sentences: number
  automatic: number
  compact: number
  empty: number
  failures: number
  interrupted: boolean
  incidents: string[]
}
export type Summary = Facts & Review
export type Adjustment = 'challenge' | 'briefing' | 'repeat'
export type Choice = { scene: string; ids: string[]; adjustment: Adjustment; accepted: boolean }
export type Journal = { revision: string; rows: Summary[]; choices: Choice[] }

export function review(value: Review): Review {
  if (!value || typeof value.self !== 'string' || !Object.hasOwn(outcomes, value.self) ||
      !fields.background.includes(value.background) || !fields.familiarity.includes(value.familiarity) ||
      !fields.obstacle.includes(value.obstacle)) throw Error('Invalid review')
  return { self: value.self, background: value.background, familiarity: value.familiarity, obstacle: value.obstacle }
}

export function conflict(row: Summary) {
  return row.self !== 'not-assessed' && row.outcome !== 'not-assessed' && row.self !== row.outcome
}

export function support(row: Facts) {
  if (row.sentences) return 'Full sentence'
  if (row.selected) return 'Phrase'
  if (row.automatic) return 'Automatic note'
  return row.opened ? 'Viewed hints' : 'No hints used'
}

export function trend(journal: Journal, scene: string) {
  const rows = journal.rows.filter(row => row.scene === scene).slice(0, 5)
  const latest = rows[0]
  const sample = rows
  const total = sample.reduce((sum, row) => sum + row.total, 0)
  const available = sample.reduce((sum, row) => sum + row.available, 0)
  const ids = sample.map(row => row.id)
  const choice = journal.choices.find(item => item.scene === scene)
  const result = (reason: string, suggestion?: Adjustment) => ({ sample, ids, available, total, choice, reason, suggestion })
  if (choice?.accepted) return result('Your practice preference is active.')
  if (sample.length < 3) return result('Save three comparable practices to see a suggestion.')
  if (sample.some(row => row.level !== latest.level || row.version !== latest.version ||
      row.strategy !== latest.strategy || support(row) !== support(latest))) return result('Practice level, version, strategy or help changed.')
  if (sample.some(row => row.interrupted || row.failures || row.obstacle === 'Technical interruption' ||
      conflict(row) || row.outcome === 'not-assessed')) return result('Interrupted, incomplete or conflicting evidence.')
  if (sample.some(row => !row.available) || available * 2 < total) return result('Hint coverage is too low to compare.')
  if (choice && choice.ids.join() === ids.join()) return result('You dismissed this suggestion.')
  if (sample.some(row => row.familiarity === 'First encounter')) return result('Allow time to get familiar with the scenario.')
  if (sample.every(row => row.outcome === 'achieved' && row.self === 'achieved' &&
      !row.opened && !row.selected && !row.automatic && row.obstacle === 'None' &&
      row.level === 'intermediate' && row.background && row.background !== 'New to this topic' && row.familiarity)) {
    return result('You confirmed independent completion throughout this window. Try one additional constraint.', 'challenge')
  }
  if (sample.every(row => row.outcome !== 'achieved' && row.self === row.outcome)) {
    if (sample.every(row => row.background === 'New to this topic' || ['Topic knowledge', 'Both'].includes(row.obstacle)))
      return result('Topic knowledge may be limiting progress. Review a short note first.', 'briefing')
    if (sample.every(row => row.obstacle === 'Finding the words' && row.background))
      return result('You reported difficulty finding the words in each practice. Repeat at the same level.', 'repeat')
  }
  return result('Keep observing. Results or learning context are still mixed.')
}

export type Change = { action: 'save' | 'edit' | 'delete' | 'clear' | 'accept' | 'decline' | 'undo'
  revision: string; id: string; review: Review }

export function change(state: Journal, command: Change, facts?: Facts) {
  const { action, id } = command
  if (action === 'save' && facts && state.rows.some(row => row.id === facts.id)) return
  if (command.revision !== state.revision) throw Error('Stale journal')
  if (action === 'clear') {
    state.rows = []
    state.choices = []
  } else if (action === 'save' && facts) {
    state.rows.unshift({ ...facts, ...review(command.review) })
    state.rows.sort((a, b) => b.at - a.at)
  } else if (action === 'edit' || action === 'delete') {
    const row = state.rows.find(item => item.id === id)
    if (!row) throw Error('Unknown practice')
    if (action === 'edit') Object.assign(row, review(command.review))
    else state.rows = state.rows.filter(item => item !== row)
    state.choices = state.choices.filter(item => !item.ids.includes(id))
  } else if (action === 'accept' || action === 'decline') {
    const { suggestion, ids } = trend(state, id)
    if (!suggestion) throw Error('Unavailable suggestion')
    state.choices = state.choices.filter(item => item.scene !== id)
    state.choices.push({ scene: id, ids, adjustment: suggestion, accepted: action === 'accept' })
  } else if (action === 'undo') {
    const choice = state.choices.find(item => item.scene === id && item.accepted)
    if (!choice) throw Error('No adjustment')
    choice.accepted = false
  } else throw Error('Invalid change')
  state.revision = crypto.randomUUID()
}
