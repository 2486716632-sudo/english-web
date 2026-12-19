// Check high-impact details before displaying an edit. This is not a semantic equivalence proof.
function anchors(text: string) {
  return text.toLowerCase().replaceAll('’', "'").match(/\d+(?:\.\d+)?|n't\b|\b(?:not|never|no|cannot|without|must|may|might|should|one|two|three|microns?|mm|refund|replacement|medium[- ]rare|well[- ]done)\b/g) ?? []
}

function field(value: unknown): value is string {
  return typeof value === 'string' && !!value.trim() && value.length <= 600
}

export function checkedFeedback(value: unknown, original: string) {
  if (!value || typeof value !== 'object') return null
  const data = value as Record<string, unknown>
  if (data.original !== original || typeof data.hasError !== 'boolean') return null
  const preserves = (text: unknown): text is string => field(text) && text !== original &&
    JSON.stringify(anchors(text)) === JSON.stringify(anchors(original))
  const upgrade = data.nativeUpgrade as Record<string, unknown> | undefined
  const nativeUpgrade = preserves(upgrade?.expression) && field(upgrade?.why)
    ? { expression: upgrade.expression, why: upgrade.why } : null

  const auditDetails = []
  let revised = original
  if (data.hasError && Array.isArray(data.auditDetails) && data.auditDetails.length <= 8) {
    for (const item of data.auditDetails) {
      if (!field(item?.type) || !field(item.wrong) || !field(item.correct) || !field(item.why) ||
          item.wrong === item.correct || !original.includes(item.wrong) || !revised.includes(item.wrong)) return null
      revised = revised.replace(item.wrong, () => item.correct)
      auditDetails.push({ type: item.type, wrong: item.wrong, correct: item.correct, why: item.why })
    }
  }
  const hasError = auditDetails.length > 0 && revised === data.optimized && preserves(revised)
  if (!hasError && !nativeUpgrade) return null
  return { original, hasError, optimized: hasError ? revised : '', auditDetails: hasError ? auditDetails : [], nativeUpgrade }
}
