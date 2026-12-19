'use client'

import { useRef, useState } from 'react'
import { SEED_SCENARIOS } from '@/domain/coach/scenarios'
import { rehearsal } from '@/domain/coach/rehearsal'
import { outcomes } from '@/domain/coach/assessment'
import { fields, conflict, support, trend, type Change, type Journal, type Review, type Adjustment } from '@/domain/coach/memory'

const button = 'rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-stone-100 disabled:opacity-50'
const labels = { challenge: 'Add one constraint', briefing: 'Review the topic first', repeat: 'Repeat at the same level' }

async function request(command?: Partial<Change>): Promise<Journal> {
  const response = await fetch('/api/coach', command ? {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(command),
  } : { cache: 'no-store' })
  if (!response.ok) throw Error('History unavailable or changed. Refresh and retry.')
  return response.json()
}

export function SavePractice({ id, review, ready }: { id: string; review: Review; ready: () => Promise<boolean> }) {
  const [status, setStatus] = useState('')
  const [saved, setSaved] = useState(false)
  async function save() {
    setStatus('Saving…')
    try {
      if (!await ready()) {
        setStatus('The session did not close cleanly. Your results are still available here.')
        return
      }
      const { revision } = await request()
      await request({ action: 'save', id, review, revision })
      setSaved(true)
      setStatus('Saved locally. Edit your assessment in Practice history.')
    } catch {
      setStatus('Save failed. Results remain here. Retry within 30 minutes.')
    }
  }
  return <div className="mb-4 rounded-xl border border-teal-200 p-3 text-left text-xs">
    <p className="mb-2">Optional local summary · goal results, self-assessment, context, hint counts and interruptions. Kept on this computer until deleted. Dialogue is excluded.</p>
    <button type="button" disabled={saved || status === 'Saving…'} onClick={save} className={button}>Save practice summary</button>
    <p role="status">{status}</p>
  </div>
}

export function PracticeHistory({ choose, resetSelection }: {
  choose: (id: string, adjustment?: Adjustment, focus?: number) => void
  resetSelection: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [state, setState] = useState<Journal>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const lastRequest = useRef(0)
  async function update(action?: Change['action'], id?: string, review?: Review) {
    const sequence = ++lastRequest.current
    setBusy(true)
    setError('')
    try {
      const updated = await request(action ? { action, id, revision: state?.revision, review } : undefined)
      if (sequence === lastRequest.current) setState(updated)
    } catch {
      if (sequence === lastRequest.current) setError('History unavailable or changed. Refresh before trying again.')
    } finally {
      if (sequence === lastRequest.current) setBusy(false)
    }
  }
  return <>
    <button type="button" className={button} onClick={() => {
      resetSelection()
      setState(undefined)
      dialog.current?.showModal()
      void update()
    }}>Practice history</button>
    <dialog ref={dialog} className="m-auto max-h-[85vh] w-[94vw] max-w-xl rounded-2xl bg-white p-5 text-left text-sm text-slate-800 shadow-xl backdrop:bg-black/30">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-bold">Practice history</h2>
        <button className={button} onClick={() => dialog.current?.close()}>Close</button>
      </div>
      <p className="mb-3 text-xs">Local profile · up to five recent attempts per scenario. Suggestions require comparable practice and at least 50% hint coverage.</p>
      {error && <p role="alert">{error}</p>}
      {busy && <p role="status">Updating…</p>}
      <fieldset disabled={busy} className="space-y-3">
        <button className={button} onClick={() => update()}>Refresh</button>
        {state?.rows.length === 0 && <p>No saved practices yet. Save a summary from a completed practice.</p>}
        {state && SEED_SCENARIOS.map(scene => {
          const rows = state.rows.filter(row => row.scene === scene.id)
          if (!scene.rubric) return null
          if (!rows.length) return <section className="flex items-center justify-between gap-3 rounded-xl border p-3" key={scene.id}>
            <span>{scene.title}</span>
            <button className={button} onClick={() => {
              dialog.current?.close()
              choose(scene.id)
            }}>Choose scenario</button>
          </section>
          const result = trend(state, scene.id)
          const active = result.choice?.accepted ? result.choice : undefined
          const retry = rehearsal(state, scene.id)
          const evidence = active?.ids ?? result.ids
          return <section key={scene.id} className="rounded-xl border p-3">
            <h3 className="font-semibold">{scene.title}</h3>
            <div className="my-3 space-y-2 rounded-lg bg-teal-50 p-3">
              <p>{rows.length} saved · Last {result.sample.length} · Hint coverage {result.available}/{result.total}</p>
              <p>{result.reason}</p>
              <p className="text-xs">Oldest to newest · {result.sample.slice().reverse().map(row => outcomes[row.outcome]).join(' → ')}</p>
              <p className="text-xs">Evidence {evidence.map(id => '#' + (rows.length - rows.findIndex(row => row.id === id))).join(', ')}</p>
              {retry && <div className="rounded-lg bg-white p-3 text-sm">
                <p className="font-semibold">Retry goal {retry.goal} · {retry.task}</p>
                <p>No matching evidence in {retry.count} saved practices. The estimate may miss other wording.</p>
                {retry.brief && <p>{retry.brief}</p>}
                <p>Try answering · {retry.question}</p>
              </div>}
              {result.suggestion && <div className="flex gap-2">
                <button className={button} onClick={() => update('accept', scene.id)}>{labels[result.suggestion]}</button>
                <button className={button} onClick={() => update('decline', scene.id)}>Dismiss</button>
              </div>}
              {active && <p>{labels[active.adjustment]} <button className={button} onClick={() => update('undo', scene.id)}>Undo</button></p>}
              <button className={button} onClick={() => {
                dialog.current?.close()
                choose(scene.id, active?.adjustment, active ? retry?.goal : undefined)
              }}>Practice this scenario</button>
            </div>
            {rows.map((row, index) => <details className="border-t py-2" key={row.id + state.revision}>
              <summary className="cursor-pointer">#{rows.length - index} · {new Date(row.at).toLocaleString()} · {outcomes[row.outcome]}</summary>
              <p className="my-2">{row.level} · {row.version} · {row.strategy} · {support(row)}</p>
              <ul className="my-2">{row.goals.map((matched, i) => <li key={i}>
                {matched ? '✓' : '—'} {scene.goals[i]?.text}
              </li>)}</ul>
              {conflict(row) && <p className="text-amber-800">Review needed · your assessment differs.</p>}
              <p>Coverage {row.available}/{row.total} · Opened {row.opened} · Selected {row.selected} · Auto {row.automatic}</p>
              <p>Entire sentences selected {row.sentences}</p>
              <p>Compact {row.compact} · Empty {row.empty} · Feedback failures {row.failures}</p>
              <p>{row.incidents.join(' · ')}</p>
              <form className="my-2 grid gap-2" onSubmit={event => {
                event.preventDefault()
                void update('edit', row.id, Object.fromEntries(new FormData(event.currentTarget)) as Review)
              }}>
                <label>Self-assessment <select name="self" defaultValue={row.self}>
                  {Object.entries(outcomes).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
                </select></label>
                {(Object.keys(fields) as (keyof typeof fields)[]).map(key => <label key={key} className="capitalize">{key} <select name={key} defaultValue={row[key]}>
                  {fields[key].map(option => <option key={option} value={option}>{option || 'Unspecified'}</option>)}
                </select></label>)}
                <div className="flex gap-2">
                  <button className={button}>Update review</button>
                  <button type="button" className={button} onClick={() => {
                    if (window.confirm('Delete this summary and recalculate suggestions?')) void update('delete', row.id)
                  }}>Delete</button>
                </div>
              </form>
            </details>)}
          </section>
        })}
        {!!state?.rows.length && <button className={button} onClick={() => {
          if (window.confirm('Delete all saved summaries and practice preferences?')) void update('clear')
        }}>Clear all history</button>}
      </fieldset>
    </dialog>
  </>
}
