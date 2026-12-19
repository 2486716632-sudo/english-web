import { afterEach, expect, it, vi } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { GradeConflict } from '@/bootstrap/word-books'
import { samples } from './book-samples'
import { preview } from '@/domain/books/catalog'
import { POST as retired } from '@/app/api/reading/[id]/vocab/route'
import { GET as article } from '@/app/api/reading/[id]/route'
import * as store from '@/bootstrap/word-books'
import { GET, POST } from '@/app/api/words/books/route'
import type { NextRequest } from 'next/server'

vi.mock('@/lib/prisma', () => ({ prisma: {
  article: { findUnique: () => ({ vocabItems: [{ word: 'check', addedToReview: true }] }) },
  word: { findFirst: () => ({ phonetic: '/tʃek/' }) },
} }))

function books(owner: string, grade: Parameters<typeof store.books>[1], db: string, catalog = samples) {
  return store.books(owner, grade, db, catalog)
}

it('never publishes synthetic books or accepts their grades on the default route', async () => {
  const db = database()
  const original = store.books
  const scoped = vi.spyOn(store, 'books').mockImplementation((owner, command, _file, catalog) => original(owner, command, db, catalog))
  try {
    expect((await GET().json()).queues.map((q: { id: string }) => q.id)).toEqual(['cet4','cet6','ielts','toefl','kaoyan','gre','sat','gmat'])
  expect((await POST(new Request('http://localhost', { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(grade) }))).status).toBe(409)
  } finally { scoped.mockRestore() }
})

const folders: string[] = []
function database() {
  const dir = mkdtempSync(join(tmpdir(), 'wp3-'))
  folders.push(dir)
  return join(dir, 'preview.sqlite')
}
afterEach(() => {
  vi.useRealTimers()
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true })
})

const grade = { book: 'travel', entryKey: 'check-v', revision: 0, rating: 3 }

it('retires the write while preserving historical flags and read-time phonetics', async () => {
  expect(retired().status).toBe(410)
  const response = await article({} as NextRequest, { params: Promise.resolve({ id: '12' }) })
  expect((await response.json()).article.vocabItems[0]).toMatchObject({ addedToReview: true, phonetic: '/tʃek/' })
})

it('isolates identical words by learner and book, including retry and next-day review', () => {
  vi.useFakeTimers()
  const db = database()
  const result = books('a', grade, db)
  expect(result.map(q => q.fresh.length)).toEqual([1, 2])
  expect(books('b', undefined, db)[0].fresh).toHaveLength(2)
  expect(books('a', grade, db)).toEqual(result)
  expect(() => books('a', { ...grade, rating: 1 }, db)).toThrow(GradeConflict)
  vi.setSystemTime(Date.now() + 86400000)
  expect(books('a', undefined, db).map(q => q.due.length)).toEqual([1, 0])
  expect(books('a', { ...grade, revision: 1, rating: 5 }, db)[0].mastered).toBe(1)
})

it('keeps distinct senses, previews, reorders and reactivates without resetting progress', () => {
  const db = database()
  const catalog = structuredClone(samples)
  expect(preview(catalog[0]).entries).toEqual(['check-v', 'record-n'])
  const initial = books('a', undefined, db)
  expect(initial.map(q => q.fresh[1].meanings[0].phonetic)).toEqual(['/ˈrekɔːd/', '/rɪˈkɔːd/'])
  books('a', { ...grade, rating: 1 }, db)
  const book = catalog[0]
  book.version++
  book.entries.reverse()
  const read = () => books('a', undefined, db, catalog)
  expect(read()[0].due[0].revision).toBe(1)
  expect(read()[0].fresh).toHaveLength(1)
  const removed = book.entries.pop()!
  book.version++
  expect(read()[0].due).toHaveLength(0)
  book.entries.push(removed)
  book.version++
  expect(read()[0].due[0].revision).toBe(1)
})

it('rolls back the first update when the second manifest fails', () => {
  const db = database()
  const before = books('a', grade, db)
  const catalog = structuredClone(samples)
  catalog[0].version++
  catalog[0].entries.pop()
  catalog[1].entries.push(catalog[1].entries[0])
  expect(() => books('a', undefined, db, catalog)).toThrow(/duplicate/)
  expect(books('a', undefined, db)).toEqual(before)
})

it('rejects invalid grades before opening storage', async () => {
  const response = await POST(new Request('http://localhost', { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...grade, rating: 0 }) }))
  expect(response.status).toBe(400)
})

it('confirms committed progress through the route and rejects a conflicting stale tab', async () => {
  const db = database()
  const original = store.books
  const scoped = vi.spyOn(store, 'books').mockImplementation((owner, command) => original(owner, command, db, samples))
  const submit = (rating: number) => POST(new Request('http://localhost', { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...grade, rating }) }))
  try {
    expect((await GET().json()).queues[0].fresh).toHaveLength(2)
    const confirmed = await (await submit(1)).json()
    expect(confirmed.queues[0].due[0].revision).toBe(1)
    expect(await (await submit(1)).json()).toEqual(confirmed)
    expect((await submit(4)).status).toBe(409)
    scoped.mockImplementationOnce(() => { throw new Error('offline') })
    expect((await submit(1)).status).toBe(503)
    expect(await GET().json()).toEqual(confirmed)
  } finally {
    scoped.mockRestore()
  }
})
