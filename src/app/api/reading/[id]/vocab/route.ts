// Retired. Old clients must never trigger enrichment or write a review.
export function POST() {
  return Response.json({ error: 'Reading vocabulary import retired' }, { status: 410 })
}
