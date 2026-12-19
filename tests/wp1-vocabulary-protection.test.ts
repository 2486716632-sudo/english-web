import { describe, expect, it, vi } from 'vitest'
import { initializeVocabulary } from '../prisma/initialize-vocabulary'
import type { Prisma } from '../src/generated/prisma/client'
import { DELETE } from '../src/app/api/words/themes/[theme]/route'

// Importing the app singleton would make its warmup query reachable during a refused delete.
vi.mock('@/lib/prisma', () => { throw new Error('Pack deletion must not load Prisma') })

const input = { word: 'record', definition: 'a written account', partOfSpeech: '', source: 'ielts' }

function mockDatabase(words: (Prisma.WordCreateManyInput & { id: number })[] = [], reviews: { wordId: number }[] = [], failOnInsertCall?: number) {
  const state = { words: structuredClone(words), reviews: structuredClone(reviews) }
  const tx = {
    $executeRaw: vi.fn().mockResolvedValue(0),
    word: { count: vi.fn(), createMany: vi.fn() },
    wordReview: { count: vi.fn().mockImplementation(async () => state.reviews.length) },
  }
  const transaction = vi.fn(async (work: (db: typeof tx) => Promise<number>) => {
    const staged = [...state.words]
    tx.word.count.mockImplementation(async () => staged.length)
    tx.word.createMany.mockImplementation(async ({ data }: { data: Prisma.WordCreateManyInput[] }) => {
      if (tx.word.createMany.mock.calls.length === failOnInsertCall) throw new Error('insert failed')
      staged.push(...data.map((row, index) => ({ ...row, id: staged.length + index + 1 })))
      return { count: data.length }
    })
    const result = await work(tx)
    state.words = staged
    return result
  })
  // This fake implements only the interactive overload used by the initializer.
  const client = { $transaction: transaction } as unknown as Parameters<typeof initializeVocabulary>[0]
  return { state, tx, client, transaction }
}

describe('ordinary vocabulary seed', () => {
  it('preserves existing words and their associated learning records', async () => {
    const words = [{ ...input, id: 41, definition: 'learner-edited meaning', source: 'generated', theme: 'travel' }]
    const reviews = [{ wordId: 41 }]
    const db = mockDatabase(words, reviews)
    await expect(initializeVocabulary(db.client, [input])).resolves.toBe(0)
    expect(db.state).toEqual({ words, reviews })
    expect(db.tx.word.createMany).not.toHaveBeenCalled()
    expect(db.tx.$executeRaw.mock.invocationCallOrder[0]).toBeLessThan(db.tx.word.count.mock.invocationCallOrder[0])
  })

  it('initializes an empty vocabulary once and preserves the IDs on repeated execution', async () => {
    const db = mockDatabase()
    await expect(initializeVocabulary(db.client, [input])).resolves.toBe(1)
    const words = structuredClone(db.state.words)
    db.state.reviews.push({ wordId: words[0].id })
    await expect(initializeVocabulary(db.client, [input])).resolves.toBe(0)
    expect(db.state.words).toEqual(words)
    expect(db.state.reviews).toEqual([{ wordId: words[0].id }])
    expect(db.tx.word.createMany).toHaveBeenCalledTimes(1)
  })

  it('refuses to import if reviews exist without any visible words', async () => {
    const db = mockDatabase([], [{ wordId: 7 }])
    await expect(initializeVocabulary(db.client, [input])).resolves.toBe(0)
    expect(db.tx.word.createMany).not.toHaveBeenCalled()
    expect(db.state.reviews).toEqual([{ wordId: 7 }])
  })

  it('stops before touching vocabulary if the writer lock fails', async () => {
    const db = mockDatabase()
    db.tx.$executeRaw.mockRejectedValueOnce(new Error('lock unavailable'))
    await expect(initializeVocabulary(db.client, [input])).rejects.toThrow('lock unavailable')
    expect(db.tx.word.count).not.toHaveBeenCalled()
    expect(db.tx.word.createMany).not.toHaveBeenCalled()
  })

  it('keeps a failed later batch within the same rollback boundary and permits a retry', async () => {
    const db = mockDatabase([], [], 2)
    const words = Array.from({ length: 101 }, (_, i) => ({ ...input, word: `word-${i}` }))
    await expect(initializeVocabulary(db.client, words)).rejects.toThrow('insert failed')
    expect(db.tx.word.createMany).toHaveBeenCalledTimes(2)
    expect(db.transaction).toHaveBeenCalledTimes(1)
    expect(db.state.words).toEqual([])
    await expect(initializeVocabulary(db.client, words)).resolves.toBe(101)
    expect(db.state.words).toHaveLength(101)
  })
})

it('rejects legacy pack deletion with a conflict without loading the database, protecting shared words and reviews', async () => {
  const result = await DELETE()
  expect(result.status).toBe(409)
  expect(await result.json()).toEqual({
    code: 'LEGACY_PACK_DELETE_BLOCKED',
    error: expect.stringContaining('review history'),
  })
})
