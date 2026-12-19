'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { plannedBooks, type Grade, type Queue } from '@/domain/books/catalog'

const endpoint = '/api/words/books'
const storageKey = 'words.selectedBook'
const button = 'rounded-xl border border-stone-300 bg-white px-4 py-3 hover:border-amber-700 disabled:opacity-50'

async function request(grade?: Grade): Promise<Queue[]> {
  const response = await fetch(endpoint, grade ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(grade),
  } : { cache: 'no-store' })
  if (!response.ok) throw new Error(String(response.status))
  const { queues } = await response.json()
  if (!Array.isArray(queues)) throw new Error('Empty catalog')
  return queues
}

export default function Books() {
  const [loaded, setLoaded] = useState(false)
  const [queues, setQueues] = useState<Queue[]>([])
  const [selected, select] = useState('')
  const [mode, setMode] = useState<'fresh' | 'due'>('fresh')
  const [shown, reveal] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, notify] = useState('')
  const [pending, retry] = useState<Grade>()
  const book = queues.find(q => q.id === selected)
  const card = book?.[mode][0]

  useEffect(() => {
    let active = true
    request().then(data => {
      if (!active) return
      setQueues(data)
      setLoaded(true)
      const saved = data.find(q => q.id === localStorage.getItem(storageKey))
      if (saved) {
        select(saved.id)
        setMode(saved.due.length ? 'due' : 'fresh')
      }
    }).catch(() => { if (active) notify('词书加载失败，请刷新。') })
    return () => { active = false }
  }, [])

  async function save(grade: Grade) {
    setBusy(true)
    notify('保存中…')
    try {
      const data = await request(grade)
      setQueues(data)
      reveal(false)
      retry(undefined)
      notify('已保存')
    } catch (error) {
      retry(grade)
      notify(error instanceof Error && error.message === '409'
        ? '进度已变化，请刷新核对。' : '保存未确认，请重试或刷新核对。')
    } finally {
      setBusy(false)
    }
  }

  return <main className="min-h-screen bg-[#f8f6f4] px-5 py-10 text-[#392d23]">
    <div className="mx-auto max-w-2xl space-y-6">
      <Link href="/words" className="text-sm">← Vocabulary</Link>
      <h1 className="mt-8 text-3xl font-bold">Word Books</h1>
      <p className="text-sm text-stone-600">考试词书 · 每本书独立安排新词和复习</p>
      <div className="grid grid-cols-2 gap-3">
        {queues.map(q => <button key={q.id} disabled={busy || !!pending} aria-pressed={selected === q.id}
          className={button + ' text-left aria-pressed:bg-[#392d23] aria-pressed:text-white'}
          onClick={() => {
            select(q.id)
            setMode(q.due.length ? 'due' : 'fresh')
            reveal(false)
            notify('')
            localStorage.setItem(storageKey, q.id)
          }}>
          <strong>{q.title}</strong>
          <span className="mt-2 block text-sm">新词 {q.freshCount ?? q.fresh.length} · 复习 {q.dueCount ?? q.due.length} · 已掌握 {q.mastered}</span>
        </button>)}
      </div>
      {loaded && plannedBooks.some(([id]) => !queues.some(q => q.id === id)) && <section>
        <h2 className="mb-3 font-semibold">筹备中的词书</h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {plannedBooks.filter(([id]) => !queues.some(q => q.id === id)).map(([id, title, code]) =>
            <li key={id} className="rounded-2xl border border-stone-200 bg-white p-5">
              <span className="text-sm font-semibold tracking-wider text-amber-800">{code}</span>
              <h3 className="mt-1 text-lg font-semibold">{title}</h3>
            </li>)}
        </ul>
        <p className="mt-4 text-sm text-stone-600">词表尚未导入。已有学习进度可在
          <Link className="underline" href="/words/dashboard">旧词库</Link> 继续使用。</p>
      </section>}
      {!book && !notice && (!loaded || queues.length > 0) && <p>{queues.length ? '选一本书开始学习' : '正在加载…'}</p>}
      {book && <>
        <div className="flex gap-3">
          {(['fresh', 'due'] as const).map(key => <button key={key} disabled={busy || !!pending}
            className={button + ' aria-pressed:border-amber-700 aria-pressed:font-bold'}
            aria-pressed={mode === key} onClick={() => { setMode(key); reveal(false); notify('') }}>
            {key === 'fresh' ? '学新词' : '到期复习'} · {(key === "fresh" ? book.freshCount : book.dueCount) ?? book[key].length}
          </button>)}
        </div>
        {card ? <section className="rounded-3xl bg-white p-7 shadow-sm">
          <h2 className="text-4xl font-semibold">{card.word}</h2>
          {shown ? <>
            {card.meanings.map((m, index) => <div key={index} className="my-6 space-y-2">
              <p className="text-stone-500">{m.pos && m.pos + " · "}{m.phonetic}</p>
              <p>{m.text && m.text + " · "}{m.translation}</p>
              <p className="text-amber-800">{m.collocations}</p>
              <p>{m.example.en}<br />{m.example.zh}</p>
            </div>)}
            <div className="flex flex-wrap gap-2">
              {['忘了', '模糊', '记得', '轻松', '已掌握'].map((label, index) =>
                <button className={button} key={label} disabled={busy || !!pending}
                  onClick={() => save({ book: selected, entryKey: card.entryKey,
                    revision: card.revision, rating: index + 1 })}>{label}</button>)}
            </div>
          </> : <button className={button + ' mt-8'} onClick={() => reveal(true)}>查看释义</button>}
        </section> : <p>{mode === 'fresh' ? '本书新词已学完' : '当前没有到期的词'}</p>}
      </>}
      <p className="text-xs text-stone-500">词表来源 <a className="underline" href="https://github.com/grhliu/wordtyper-vocabularies">WordTyper / ECDICT (MIT)</a> · 第三方备考资料</p>
      <p role="status">{notice}</p>
      {pending && !busy && !notice.includes('进度已变化') &&
        <button className={button} onClick={() => save(pending)}>重试保存</button>}
      {(pending || (!queues.length && notice)) && !busy &&
        <button className={button} onClick={() => location.reload()}>刷新核对</button>}
    </div>
  </main>
}
