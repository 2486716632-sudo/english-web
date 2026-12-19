export function roleGuidance(id: string, answer: string) {
  if (id === 'restaurant-standoff') {
    if (/\b(refund|money back)\b/i.test(answer)) return 'A refund requires manager approval. Offer to check, never promise it.'
    if (/\b(replace|replacement|remake|another steak)\b/i.test(answer)) return 'Confirm the requested doneness before arranging a replacement.'
    return 'Clarify the issue first. Do not volunteer compensation or invent restaurant policy.'
  }
  if (id === 'racecar-engine') {
    return /\b(remeasure|measure again|gauge|double.check)\b/i.test(answer)
      ? 'Ask what evidence would resolve the discrepancy before the deadline. Do not invent readings.'
      : 'You are short on time. Ask for a reason to recheck before replacing parts. Never declare the bearing safe.'
  }
  return 'Maintain your own position. Ask for missing information instead of supplying the learner’s answer.'
}

export function hasUnsupportedBearingClaim(text: string) {
  return /\b(?:runout|run-out|over spec|out of spec|same reference surface we used|last time we measured)\b/i.test(text)
}

export const bearingFacts = 'The only reported fact is a possible two-micron discrepancy on the main bearing. The measurement type, tolerance limits and prior setup are unknown. Ask for evidence. Do not assert runout, failed specifications or previous measurements.'
