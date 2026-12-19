import type { Prisma, PrismaClient } from '../src/generated/prisma/client'

export async function initializeVocabulary(
  prisma: Pick<PrismaClient, '$transaction'>,
  words: Prisma.WordCreateManyInput[],
): Promise<number> {
  if (words.length === 0) throw new Error('Seed data must contain vocabulary.')

  return prisma.$transaction(async (tx) => {
    // Exclude other writers between checking the tables and committing the first seed.
    await tx.$executeRaw`LOCK TABLE "Word", "WordReview" IN SHARE ROW EXCLUSIVE MODE`
    if (await tx.word.count() > 0 || await tx.wordReview.count() > 0) return 0

    const batchSize = 100
    for (let start = 0; start < words.length; start += batchSize) {
      await tx.word.createMany({ data: words.slice(start, start + batchSize) })
    }
    return words.length
  }, { isolationLevel: 'ReadCommitted', timeout: 30_000 })
}
