import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { sm2 } from '@/lib/sm2'
import { preview, type Book, type Grade, type Queue } from '@/domain/books/catalog'

export class GradeConflict extends Error {}

// Local single-learner preview. No Prisma connection or legacy Word lookup.
export function books(owner: string, grade?: Grade, file?: string, catalog: Book[] = []) {
  // An empty catalog has no active editions.
  if (!catalog.length) {
    if (grade) throw new GradeConflict()
    return []
  }
  const sqlite = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite')
  const directory = join(process.cwd(), '.books-local')
  if (!file) mkdirSync(directory, { recursive: true })
  const db = new sqlite.DatabaseSync(file ?? join(directory, 'preview.sqlite'))
  try {
    db.exec(`PRAGMA busy_timeout=2000;
      BEGIN IMMEDIATE;
      CREATE TABLE IF NOT EXISTS books(id TEXT PRIMARY KEY, version INTEGER, manifest TEXT);
      CREATE TABLE IF NOT EXISTS entries(book TEXT, entryKey TEXT, active INTEGER, position INTEGER,
        content TEXT, PRIMARY KEY(book, entryKey));
      CREATE TABLE IF NOT EXISTS reviews(owner TEXT, book TEXT, entryKey TEXT, revision INTEGER,
        rating INTEGER, interval INTEGER, repetitions INTEGER, easiness REAL, due INTEGER,
        PRIMARY KEY(owner, book, entryKey));`)
    for (const book of catalog) {
      preview(book)
      const old = db.prepare('SELECT version,manifest FROM books WHERE id=?').get(book.id)
      const manifest = JSON.stringify(book)
      if (old?.manifest === manifest) continue
      if (old && Number(old.version) >= book.version) throw new Error('Book version conflict')
      db.prepare('INSERT OR REPLACE INTO books VALUES(?,?,?)').run(book.id, book.version, manifest)
      db.prepare('UPDATE entries SET active=0 WHERE book=?').run(book.id)
      const write = db.prepare(`INSERT INTO entries VALUES(?,?,1,?,?) ON CONFLICT(book,entryKey)
        DO UPDATE SET active=1, position=excluded.position, content=excluded.content`)
      book.entries.forEach((entry, i) => write.run(book.id, entry.entryKey, i, JSON.stringify(entry)))
    }

    const read = db.prepare(`SELECT e.content, e.entryKey, r.revision, r.rating, r.interval,
      r.repetitions, r.easiness, r.due FROM entries e LEFT JOIN reviews r
      ON r.book=e.book AND r.entryKey=e.entryKey AND r.owner=?
      WHERE e.book=? AND e.active=1 ORDER BY r.due, e.position`)
    if (grade) {
      const { book, entryKey, revision, rating } = grade
      if (!catalog.some(b => b.id === book) || ![1,2,3,4,5].includes(rating)) throw new GradeConflict()
      const row = read.all(owner, book).find(r => r.entryKey === entryKey)
      if (!row) throw new GradeConflict()
      const current = Number(row.revision ?? 0)
      // A retry after losing the response can confirm the same write only once.
      if (revision === current) {
        if (row.rating === 5 || Number(row.due) > Date.now()) throw new GradeConflict()
        const next = sm2(rating, current ? {
          interval: Number(row.interval), easiness: Number(row.easiness), repetitions: Number(row.repetitions),
        } : undefined)
        db.prepare('INSERT OR REPLACE INTO reviews VALUES(?,?,?,?,?,?,?,?,?)')
          .run(owner, book, entryKey, current + 1, rating, next.interval, next.repetitions,
            next.easiness, next.nextReviewAt.getTime())
      } else if (revision !== current - 1 || row.rating !== rating) throw new GradeConflict()
    }

    const result = catalog.map(({ id, title }) => {
      const queue: Queue = { id, title, due: [], fresh: [], mastered: 0, freshCount: 0, dueCount: 0 }
      for (const row of read.all(owner, id)) {
        const card = { ...JSON.parse(String(row.content)), revision: Number(row.revision ?? 0) }
        if (!row.revision) {
          queue.freshCount!++
          if (queue.fresh.length < 20) queue.fresh.push(card)
        }
        else if (row.rating === 5) queue.mastered++
        else if (Number(row.due) <= Date.now()) {
          queue.dueCount!++
          if (queue.due.length < 20) queue.due.push(card)
        }
      }
      return queue
    })
    db.exec('COMMIT')
    return result
  } finally {
    db.close() // SQLite rolls back any uncommitted transaction.
  }
}
