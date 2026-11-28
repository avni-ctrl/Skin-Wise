import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Footer from '../components/Footer'
import WhereToBuy from '../components/WhereToBuy'
import { useAuth } from '../context/AuthContext'
import { addProductFromWeb } from '../services/lookup'
import { rankProducts, parseIntent, loadPool, clearPool, SKIN_TYPES, CONCERNS, KEY_INGREDIENTS } from '../services/bestPicks'

const EXAMPLES = ['Face wash for oily skin', 'Sunscreen for acne', 'Moisturizer for dry skin', 'Serum for pigmentation']
const PRICES = [{ l: 'Any price', v: 0 }, { l: 'Under ₹300', v: 300 }, { l: 'Under ₹500', v: 500 }, { l: 'Under ₹1000', v: 1000 }]
const CATS = ['Cleanser', 'Sunscreen', 'Moisturizer', 'Active Serum', 'Toner/Mist', 'Mask/Treatment', 'Eye Care', 'Face Oil', 'Lip Care']

const tone = (label) => (label === 'SAFE' ? 'var(--accent)' : label === 'CAUTION' ? 'var(--amber)' : 'var(--terra)')

function Select({ value, onChange, children, label }) {
  return (
    <label className="flex flex-col gap-1 text-[0.68rem] uppercase tracking-wider text-ink2">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)} className="rounded-xl border border-line bg-card px-3 py-2 text-[0.82rem] normal-case tracking-normal text-ink">
        {children}
      </select>
    </label>
  )
}

export default function BestPicks() {
  const { profile } = useAuth()
  const [text, setText] = useState('')
  const [submitted, setSubmitted] = useState('')
  const [f, setF] = useState({ category: '', skinType: '', concern: '', brand: '', maxPrice: 0, keyIngredient: '' })
  const [brands, setBrands] = useState([])
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const [web, setWeb] = useState({ state: 'idle', message: '' })

  const intent = useMemo(() => parseIntent(submitted), [submitted])
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }))

  useEffect(() => {
    loadPool().then((p) => setBrands([...new Set(p.map((x) => x.brand?.name).filter(Boolean))].sort())).catch(() => {})
  }, [])

  // Effective profile: the saved quiz profile, with any filter chosen here taking priority.
  const effective = useMemo(() => {
    const skinType = f.skinType || intent.skinType || profile?.skin_type || null
    const concern = f.concern || intent.concern
    const concerns = concern ? [concern] : profile?.skin_concerns ?? []
    if (!profile && !skinType && !concerns.length) return null
    return { ...(profile ?? {}), skin_type: skinType, skin_concerns: concerns, known_allergens: profile?.known_allergens ?? [] }
  }, [profile, f.skinType, f.concern, intent])

  useEffect(() => {
    let live = true
    setRows(null)
    setError('')
    rankProducts({
      filters: { category: f.category || intent.category, words: intent.words, brand: f.brand, maxPrice: f.maxPrice, keyIngredient: f.keyIngredient },
      profile: effective,
    })
      .then((r) => live && setRows(r))
      .catch((e) => { console.error(e); live && setError('Could not load products right now. Please try again.') })
    return () => { live = false }
  }, [f, intent, effective])

  async function searchWeb() {
    setWeb({ state: 'searching', message: '' })
    const res = await addProductFromWeb(submitted)
    if (res.status === 'ready') {
      clearPool()
      setWeb({ state: 'idle', message: 'Added! Refreshing the list…' })
      setSubmitted((s) => s + ' ')
    } else {
      setWeb({ state: 'idle', message: 'We could not read a full ingredient list for that one on the web.' })
    }
  }

  const personal = Boolean(effective)

  return (
    <div className="px-4 md:px-8">
      <div className="mx-auto max-w-[1100px] pt-32">
        <p className="text-center text-[0.75rem] uppercase tracking-[0.2em] text-gold2">best for my skin</p>
        <h1 className="mt-3 text-center text-[2.4rem] leading-tight text-ink" style={{ fontFamily: 'var(--font-display)' }}>
          Find the <em>best products</em> for you
        </h1>
        <p className="mx-auto mt-3 max-w-[560px] text-center text-[0.92rem] text-ink2">
          Type a product or a need — like “face wash for oily skin”. We score every product’s real ingredient list for your skin and show where to buy it.
        </p>

        <form onSubmit={(e) => { e.preventDefault(); setSubmitted(text.trim()); setWeb({ state: 'idle', message: '' }) }} className="mx-auto mt-8 flex max-w-[640px] gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Face wash for oily skin…"
            className="min-w-0 flex-1 rounded-full border border-line bg-card px-5 py-3 text-[0.95rem] text-ink outline-none focus:border-accent"
          />
          <button className="rounded-full bg-accent px-6 py-3 text-[0.85rem] font-medium text-on-accent">Search</button>
        </form>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {EXAMPLES.map((e) => (
            <button key={e} onClick={() => { setText(e); setSubmitted(e) }} className="rounded-full border border-line px-3 py-1 text-[0.75rem] text-ink2 hover:text-ink">{e}</button>
          ))}
        </div>

        <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-6">
          <Select label="Type" value={f.category || intent.category || ''} onChange={(v) => set('category', v)}>
            <option value="">All</option>{CATS.map((c) => <option key={c}>{c}</option>)}
          </Select>
          <Select label="Skin type" value={f.skinType || intent.skinType || ''} onChange={(v) => set('skinType', v)}>
            <option value="">{profile?.skin_type ? `Mine (${profile.skin_type})` : 'Any'}</option>{SKIN_TYPES.map((c) => <option key={c}>{c}</option>)}
          </Select>
          <Select label="Concern" value={f.concern || intent.concern || ''} onChange={(v) => set('concern', v)}>
            <option value="">{profile?.skin_concerns?.length ? 'My concerns' : 'Any'}</option>{CONCERNS.map((c) => <option key={c}>{c}</option>)}
          </Select>
          <Select label="Brand" value={f.brand} onChange={(v) => set('brand', v)}>
            <option value="">All brands</option>{brands.map((b) => <option key={b}>{b}</option>)}
          </Select>
          <Select label="Key ingredient" value={f.keyIngredient} onChange={(v) => set('keyIngredient', v)}>
            <option value="">Any</option>{KEY_INGREDIENTS.map((c) => <option key={c}>{c}</option>)}
          </Select>
          <Select label="Price" value={f.maxPrice} onChange={(v) => set('maxPrice', Number(v))}>
            {PRICES.map((p) => <option key={p.v} value={p.v}>{p.l}</option>)}
          </Select>
        </div>

        {!personal && (
          <p className="mt-4 text-center text-[0.8rem] text-ink2">
            Scores are general right now. <Link to="/build" className="text-accent underline">Take the 2-minute quiz</Link> to rank everything for your own skin.
          </p>
        )}

        <div className="mt-8">
          {error && <p className="py-10 text-center text-terra">{error}</p>}
          {rows == null && !error && <p className="py-10 text-center italic text-ink2">Scoring products…</p>}
          {rows && rows.length === 0 && (
            <div className="rounded-2xl border border-line bg-card/80 p-8 text-center">
              <p className="text-ink">No product with a readable ingredient list matched this yet.</p>
              {submitted && (
                <>
                  <button onClick={searchWeb} disabled={web.state === 'searching'} className="mt-4 rounded-full bg-accent px-6 py-2.5 text-[0.85rem] text-on-accent disabled:opacity-60">
                    {web.state === 'searching' ? 'Searching the web… (up to a minute)' : `Search the web for “${submitted}”`}
                  </button>
                  {web.message && <p className="mt-3 text-[0.8rem] text-ink2">{web.message}</p>}
                </>
              )}
            </div>
          )}
          {rows && rows.length > 0 && (
            <>
              <p className="mb-4 text-[0.8rem] text-ink2">{rows.length} product{rows.length > 1 ? 's' : ''}, best match first</p>
              <div className="grid gap-4 md:grid-cols-2">
                {rows.map((r, i) => {
                  const p = r.product
                  const reason = r.flags.find((x) => x.type !== 'good') ?? r.flags.find((x) => x.type === 'good')
                  return (
                    <article key={p.id} className="rounded-2xl border border-line bg-card/85 p-5">
                      <div className="flex items-start gap-4">
                        <div className="grid h-16 w-16 shrink-0 place-items-center rounded-full border-2 text-center" style={{ borderColor: tone(r.label), color: tone(r.label) }}>
                          <div><p className="text-[1.25rem] leading-none">{r.score}</p><p className="text-[0.55rem]">/100</p></div>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[0.7rem] uppercase tracking-wider text-ink2">#{i + 1} · {p.brand?.name} · {p.category}</p>
                          <h3 className="mt-1 text-[0.98rem] leading-snug text-ink">{p.name}</h3>
                          <p className="mt-1 text-[0.8rem]" style={{ color: tone(r.label) }}>
                            {r.label === 'SAFE' ? 'Good for you' : r.label === 'CAUTION' ? 'Use with care' : 'Not recommended'}
                            <span className="text-ink2"> · {p.price_inr ? `₹${p.price_inr}` : 'price not listed'}</span>
                          </p>
                        </div>
                      </div>
                      {reason && <p className="mt-3 text-[0.8rem] text-ink2">{reason.type === 'good' ? '✓' : '⚠'} {reason.text}</p>}
                      {p.ingredients_status === 'estimated' && (
                        <p className="mt-2 text-[0.72rem] italic text-ink2">Ingredient list is an estimate — check the pack before buying.</p>
                      )}
                      <WhereToBuy product={p} className="mt-4" />
                    </article>
                  )
                })}
              </div>
            </>
          )}
        </div>
      </div>
      <Footer />
    </div>
  )
}
