import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { plannedBooks, type Book } from '@/domain/books/catalog'

let cached: Book[] | undefined

export function wordtyperCatalog(): Book[] {
  if (cached) return cached
  cached = plannedBooks.map(([id, title]) => {
    const filename = id === 'ielts' ? 'ielts_core' : id
    const path = join(process.cwd(), 'data', 'wordtyper', filename + '.json')
    const data = JSON.parse(readFileSync(path, 'utf8')) as {
      wordCount: number; words: { word: string; phonetic: string; translations: string[] }[]
    }
    if (data.words.length !== data.wordCount) throw new Error('WordTyper count mismatch')
    return {
      id, title, version: 2, source: 'wordtyper', license: 'MIT', fallbackPolicy: 'none',
      entries: data.words.map(w => ({
        entryKey: 'word-' + Buffer.from(w.word, 'utf8').toString('hex'),
        word: w.word,
        meanings: w.translations.map(translation => ({
          pos: '', phonetic: w.phonetic || '', text: '', translation,
          collocations: '', example: { en: '', zh: '' },
        })),
      })),
    }
  })
  return cached
}
