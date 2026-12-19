export type HintAvailability = 'available' | 'opening' | 'compact-screen' | 'feedback-unavailable' | 'empty'

export interface PracticeOpportunity {
  id: string
  availability: HintAvailability
  opened: boolean
  selected: boolean
  fullSentence?: boolean
  autoShown: boolean
}

export function summarizePractice(opportunities: Iterable<PracticeOpportunity>) {
  const unique = new Map<string, PracticeOpportunity>()
  for (const opportunity of opportunities) {
    const prior = unique.get(opportunity.id)
    unique.set(opportunity.id, prior ? {
      ...prior,
      opened: prior.opened || opportunity.opened,
      fullSentence: prior.fullSentence || opportunity.fullSentence,
      selected: prior.selected || opportunity.selected,
      autoShown: prior.autoShown || opportunity.autoShown,
    } : opportunity)
  }
  const result = { total: unique.size, available: 0, opened: 0, selected: 0, fullSentences: 0, autoShown: 0,
    unavailable: { opening: 0, 'compact-screen': 0, 'feedback-unavailable': 0, empty: 0 } }
  for (const opportunity of unique.values()) {
    if (opportunity.autoShown) result.autoShown++
    if (opportunity.availability !== 'available') {
      result.unavailable[opportunity.availability]++
      continue
    }
    result.available++
    if (opportunity.opened) result.opened++
    if (opportunity.selected) result.selected++
    if (opportunity.selected && opportunity.fullSentence) result.fullSentences++
  }
  return result
}

export function formatPracticeRate(count: number, total: number) {
  return total === 0 ? '0/0 (no comparable opportunities)' : `${count}/${total} (${Math.round(count / total * 100)}%)`
}
