import { useEffect, useState } from 'react'
import { buildAdvice } from '../services/routineAdvice'
import WhereToBuy from './WhereToBuy'
import DidntSuit from './DidntSuit'

// "What your routine needs" — advice from the user's quiz profile + saved routine.
export default function RoutineAdvice({ items, profile, onAdd, userId, exclude = [], onDisliked }) {
  const [advice, setAdvice] = useState(null)
  const [error, setError] = useState(false)
  const key = items.map((i) => `${i.id}:${i.time_of_day}`).join(',') + '|' + exclude.join(',')

  useEffect(() => {
    let live = true
    setAdvice(null)
    setError(false)
    buildAdvice({ items, profile, exclude }).then((a) => live && setAdvice(a)).catch((e) => { console.error(e); live && setError(true) })
    return () => { live = false }
  }, [key, profile])

  if (!profile) return null
  return (
    <section className="mt-12 rounded-2xl border border-line bg-card/85 p-6">
      <p className="text-[0.72rem] uppercase tracking-[0.2em] text-gold2">advice for your routine</p>
      <h3 className="mt-1 text-[1.4rem] text-ink" style={{ fontFamily: 'var(--font-display)' }}>
        Based on your {profile.skin_type ? `${profile.skin_type} skin` : 'profile'}
        {profile.skin_concerns?.length ? ` · ${profile.skin_concerns.join(', ')}` : ''}
      </h3>

      {error && <p className="mt-4 text-[0.85rem] text-ink2">Could not prepare advice right now.</p>}
      {!advice && !error && <p className="mt-4 italic text-ink2">Reading your routine…</p>}

      {advice && (
        <div className="mt-5 space-y-6">
          {advice.tips.map((t) => <p key={t} className="text-[0.85rem] text-amber">💡 {t}</p>)}

          {advice.fit.length > 0 && (
            <div>
              <p className="text-[0.82rem] font-medium text-ink">Worth a second look</p>
              <ul className="mt-2 space-y-2">
                {advice.fit.map((f) => (
                  <li key={f.item.id} className="text-[0.82rem] text-ink2">
                    <span className="text-ink">{f.item.product?.name}</span> ({f.score}/100) — {f.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {advice.gaps.length === 0 && advice.fit.length === 0 && (
            <p className="text-[0.88rem] text-accent">Your routine covers the basics and your concerns. Nice work.</p>
          )}

          {advice.suggestions.map(({ gap, picks }, i) => (
            <div key={i}>
              <p className="text-[0.82rem] font-medium text-ink">
                You can add a {gap.category.toLowerCase()} <span className="text-ink2">({gap.time}{gap.concern ? ` · for ${gap.concern}` : ''})</span>
              </p>
              <p className="text-[0.78rem] text-ink2">{gap.why}</p>
              {picks.length === 0 ? (
                <p className="mt-2 text-[0.78rem] italic text-ink2">We do not have a checked match yet — try the Best Picks page.</p>
              ) : (
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  {picks.map((r) => (
                    <div key={r.product.id} className="rounded-xl border border-line p-4">
                      <p className="text-[0.7rem] text-ink2">{r.product.brand?.name}</p>
                      <p className="text-[0.88rem] text-ink">{r.product.name}</p>
                      <p className="mt-1 text-[0.78rem] text-accent">{r.score}/100 for you{r.product.price_inr ? ` · ₹${r.product.price_inr}` : ''}</p>
                      <WhereToBuy product={r.product} className="mt-3" />
                      <button onClick={() => onAdd(r.product, gap.time)} className="mt-3 rounded-full bg-accent px-4 py-1.5 text-[0.75rem] text-on-accent">
                        Add to {gap.time}
                      </button>
                      {userId && <DidntSuit userId={userId} productId={r.product.id} onDone={onDisliked} />}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
