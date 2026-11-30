import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchRoutine } from '../services/recommend'
import DidntSuit from './DidntSuit'
import WhereToBuy from './WhereToBuy'

const tone = (v) => (v === 'SAFE' ? 'var(--accent)' : v === 'CAUTION' ? 'var(--amber)' : 'var(--terra)')

// The routine the SkinWise brain built for this person, step by step.
export default function PersonalRoutine({ userId, profile, items, onAdd }) {
  const [routine, setRoutine] = useState(null)
  const [state, setState] = useState('idle') // idle | loading | ready | error
  const [error, setError] = useState('')
  const [swapping, setSwapping] = useState(null)

  async function load(opts = {}) {
    setState('loading')
    setError('')
    try {
      const r = await fetchRoutine(opts)
      setRoutine(r.routine)
      setState('ready')
    } catch (e) {
      setError(e.message)
      setState('error')
    }
  }

  useEffect(() => {
    if (profile?.skin_type) load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, profile?.skin_type])

  async function swap(stepId) {
    setSwapping(stepId)
    try {
      const r = await fetchRoutine({ swapStep: stepId })
      setRoutine(r.routine)
    } catch (e) {
      setError(e.message)
    } finally {
      setSwapping(null)
    }
  }

  const inRoutine = (productId, time) => items.some((i) => i.product_id === productId && i.time_of_day === time)
  async function addAll(step) {
    for (const t of step.times) if (!inRoutine(step.product.id, t)) await onAdd({ ...step.product, brand: { name: step.product.brand } }, t)
  }

  if (!profile?.skin_type) {
    return (
      <section className="mt-12 rounded-2xl border border-line bg-card/85 p-6 text-center">
        <p className="text-[0.9rem] text-ink2">Take the skin quiz and we'll build your routine.</p>
        <Link to="/quiz" className="mt-4 inline-block rounded-full bg-accent px-6 py-2 text-[0.8rem] text-on-accent">Take the quiz</Link>
      </section>
    )
  }

  return (
    <section className="mt-12 rounded-2xl border border-line bg-card/85 p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[0.72rem] uppercase tracking-[0.2em] text-gold2">built for you</p>
          <h3 className="mt-1 text-[1.5rem] text-ink" style={{ fontFamily: 'var(--font-display)' }}>
            Your {profile.skin_type} skin routine
          </h3>
          {routine?.summary && <p className="mt-2 max-w-xl text-[0.85rem] text-ink2">{routine.summary}</p>}
        </div>
        <div className="flex gap-3 text-[0.75rem]">
          <Link to="/quiz" className="text-ink2 underline-offset-4 hover:underline">Update my answers</Link>
          <button onClick={() => load({ refresh: true })} disabled={state === 'loading'} className="text-ink2 underline-offset-4 hover:underline disabled:opacity-40">Rebuild</button>
        </div>
      </div>

      {state === 'loading' && (
        <p className="mt-6 italic text-ink2" style={{ fontFamily: 'var(--font-display)' }}>
          Reading every product for your skin… the first time can take up to a minute while we check new ingredient lists.
        </p>
      )}
      {state === 'error' && <p className="mt-6 text-[0.85rem] text-terra">{error}</p>}

      {state === 'ready' && routine && (
        <>
          <ol className="mt-6 space-y-4">
            {routine.steps.map((s, i) => (
              <li key={s.id} className="rounded-xl border border-line p-5">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-[0.72rem] uppercase tracking-[0.18em] text-ink2">
                    {i + 1}. {s.label} <span className="normal-case tracking-normal">· {s.times.join(' + ')}</span>
                  </p>
                  {s.product && s.score != null && (
                    <span className="text-[0.75rem]" style={{ color: tone(s.verdict) }}>{s.score}/100 for you</span>
                  )}
                </div>

                {!s.product ? (
                  <p className="mt-2 text-[0.85rem] italic text-ink2">{s.why}</p>
                ) : swapping === s.id ? (
                  <p className="mt-3 italic text-ink2">Finding a better match…</p>
                ) : (
                  <>
                    <p className="mt-2 text-[0.72rem] text-ink2">{s.product.brand}</p>
                    <p className="text-[1rem] text-ink">
                      {s.product.name}
                      {s.product.format && <span className="ml-2 rounded-full border border-line px-2 py-0.5 text-[0.65rem] text-ink2">{s.product.format}</span>}
                      {s.product.price_inr ? <span className="ml-2 text-[0.8rem] text-ink2">₹{s.product.price_inr}</span> : null}
                    </p>
                    <p className="mt-2 text-[0.85rem] text-ink">{s.why}</p>
                    {s.how_to_use && <p className="mt-1 text-[0.8rem] text-ink2">How: {s.how_to_use}</p>}
                    {s.rules?.filter((r) => r.source).map((r, k) => (
                      <p key={k} className="mt-1 text-[0.72rem] text-ink2">Source: {r.source}</p>
                    ))}
                    <WhereToBuy product={{ ...s.product, brand: { name: s.product.brand } }} className="mt-3" />
                    <div className="mt-1 flex flex-wrap items-start gap-3">
                      {s.times.every((t) => inRoutine(s.product.id, t)) ? (
                        <span className="mt-3 text-[0.75rem] text-accent">In your routine ✓</span>
                      ) : (
                        <button onClick={() => addAll(s)} className="mt-3 rounded-full bg-accent px-4 py-1.5 text-[0.75rem] text-on-accent">
                          Add to {s.times.join(' + ')}
                        </button>
                      )}
                      <DidntSuit userId={userId} productId={s.product.id} label="Didn't suit me — show another" onDone={() => swap(s.id)} />
                    </div>
                  </>
                )}
              </li>
            ))}
          </ol>

          {routine.conflicts?.length > 0 && (
            <div className="mt-5 space-y-1">
              {routine.conflicts.map((c, i) => (
                <p key={i} className="text-[0.8rem] text-amber">⚠ {c.explanation}{c.fix ? ` — ${c.fix}` : ''}</p>
              ))}
            </div>
          )}

          {routine.tips?.length > 0 && (
            <div className="mt-6">
              <p className="text-[0.82rem] font-medium text-ink">For you</p>
              <ul className="mt-2 space-y-1">
                {routine.tips.map((t) => <li key={t} className="text-[0.82rem] text-ink2">· {t}</li>)}
              </ul>
            </div>
          )}
          <p className="mt-6 text-[0.7rem] text-ink2">Patch test anything new for 2–3 days. This is ingredient guidance, not medical advice.</p>
        </>
      )}
    </section>
  )
}
