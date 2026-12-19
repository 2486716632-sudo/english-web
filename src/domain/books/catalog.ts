export interface Meaning {
  pos: string
  phonetic: string
  text: string
  translation: string
  collocations: string
  example: { en: string; zh: string }
}

export interface Entry {
  entryKey: string
  word: string
  meanings: Meaning[]
}

export interface Book {
  id: string
  title: string
  version: number
  source: 'synthetic' | 'wordtyper'
  license: 'local-preview' | 'MIT'
  fallbackPolicy: 'none'
  entries: Entry[]
}

export const plannedBooks = [
  ['cet4', '大学英语四级', 'CET-4'],
  ['cet6', '大学英语六级', 'CET-6'],
  ['ielts', '雅思', 'IELTS'],
  ['toefl', '托福', 'TOEFL'],
  ['kaoyan', '考研英语', '考研'],
  ['gre', 'GRE 核心词汇', 'GRE'],
  ['sat', 'SAT 备考词汇', 'SAT'],
  ['gmat', 'GMAT 备考词汇', 'GMAT'],
] as const

export type Card = Entry & { revision: number }
export type Queue = { id: string; title: string; due: Card[]; fresh: Card[]; mastered: number; freshCount?: number; dueCount?: number }
export type Grade = { book: string; entryKey: string; revision: number; rating: number }

export function preview(book: Book) {
  const keys = new Set<string>()
  const valid = (s: string) => typeof s === 'string' && !!s.trim() && s.length <= 500
  const key = (s: string) => valid(s) && /^[a-z0-9-]+$/.test(s)
  if (!key(book.id) || !valid(book.title) || !((book.source === 'synthetic' && book.license === 'local-preview') ||
        (book.source === 'wordtyper' && book.license === 'MIT')) || book.fallbackPolicy !== 'none' ||
      !Number.isSafeInteger(book.version) || book.version < 1 || !book.entries.length) {
    throw new Error('Invalid preview manifest')
  }
  for (const entry of book.entries) {
    if (!key(entry.entryKey) || keys.has(entry.entryKey) || !valid(entry.word) ||
        !entry.meanings.length || !entry.meanings.every(m =>
          (book.source === 'wordtyper' ? valid(m.translation) :
            [m.pos, m.phonetic, m.text, m.translation, m.collocations, m.example?.en, m.example?.zh].every(valid)))) {
      throw new Error('Invalid or duplicate entry')
    }
    keys.add(entry.entryKey)
  }
  return { book: book.id, version: book.version, entries: [...keys] }
}
