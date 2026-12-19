import { books, GradeConflict } from '@/bootstrap/word-books'
import { wordtyperCatalog } from '@/bootstrap/wordtyper-catalog'
import type { Grade } from '@/domain/books/catalog'

function respond(grade?: Grade) {
  try {
    return Response.json({ queues: books('local-default-user', grade, undefined, wordtyperCatalog()) }, {
      headers: { 'Cache-Control': 'no-store' },
    })
  } catch (error) {
    return new Response(null, { status: error instanceof GradeConflict ? 409 : 503 })
  }
}

export function GET() {
  return respond()
}

export async function POST(request: Request) {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return new Response(null, { status: 415 })
  }
  const grade = await request.json().catch(() => null)
  if (typeof grade?.book !== 'string' || typeof grade.entryKey !== 'string' ||
      !Number.isSafeInteger(grade.revision) || grade.revision < 0 || ![1,2,3,4,5].includes(grade.rating)) {
    return new Response(null, { status: 400 })
  }
  return respond(grade)
}
