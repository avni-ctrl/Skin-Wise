// Advice for a user's saved routine, based on their quiz profile.
// Everything comes from real data: the profile, the products' ingredient lists,
// the conflict table and the same scoring engine as Formula Lab.
import { getIngredientsForProducts, getProductIngredients } from './catalog'
import { checkProductAgainstRoutine } from './conflicts'
import { CONCERN_ACTIVES, scoreFormula } from './scoring'
import { rankProducts } from './bestPicks'

const NEEDS = {
  AM: [
    { category: 'Cleanser', why: 'A gentle cleanser starts the day on a clean base.' },
    { category: 'Moisturizer', why: 'A moisturizer keeps your skin barrier strong.' },
    { category: 'Sunscreen', why: 'Sunscreen is the single most important morning step — it protects against pigmentation and ageing.' },
  ],
  PM: [
    { category: 'Cleanser', why: 'Cleansing at night removes sunscreen, dirt and pollution.' },
    { category: 'Moisturizer', why: 'A night moisturizer helps your skin repair while you sleep.' },
  ],
}

const lc = (s) => String(s ?? '').toLowerCase()

export async function buildAdvice({ items, profile, exclude = [] }) {
  const advice = { fit: [], gaps: [], suggestions: [], tips: [] }
  if (!profile) return advice

  const ids = [...new Set(items.map((i) => i.product_id))]
  const ingMap = ids.length ? await getIngredientsForProducts(ids) : {}

  // 1. Products already in the routine that don't suit this skin.
  for (const id of ids) {
    const full = await getProductIngredients(id)
    if (full.length < 3) continue
    const s = scoreFormula({ ingredients: full, profile })
    if (s.label !== 'SAFE') {
      const item = items.find((i) => i.product_id === id)
      const flag = s.flags.find((f) => f.type !== 'good')
      advice.fit.push({ item, score: s.score, label: s.label, reason: flag?.text ?? 'Not the best match for your profile.' })
    }
  }

  // 2. Missing steps.
  const have = (tod) => new Set(items.filter((i) => i.time_of_day === tod).map((i) => i.product?.category))
  const gaps = []
  for (const tod of ['AM', 'PM']) {
    const present = have(tod)
    for (const n of NEEDS[tod]) if (!present.has(n.category)) gaps.push({ kind: 'step', time: tod, category: n.category, why: n.why })
  }

  // 3. Concerns nothing in the routine addresses.
  const names = new Set(Object.values(ingMap).flat().map((i) => lc(i.inci_name)))
  const concerns = (profile.skin_concerns ?? []).map(lc)
  for (const c of concerns) {
    const actives = (CONCERN_ACTIVES[c] ?? []).map(lc)
    if (actives.length && !actives.some((a) => names.has(a))) {
      gaps.push({ kind: 'concern', time: c === 'pigmentation' || c === 'dullness' ? 'AM' : 'PM', category: 'Active Serum', concern: c, why: `Nothing in your routine targets ${c} yet.` })
    }
  }
  advice.gaps = gaps

  // 4. Concrete product suggestions for each gap (no clashes with what they already use).
  for (const g of gaps.slice(0, 5)) {
    const p = { ...profile, skin_concerns: g.concern ? [g.concern] : profile.skin_concerns ?? [] }
    const ranked = await rankProducts({ filters: { category: g.category }, profile: p, limit: 15, exclude })
    const timeItems = items.filter((i) => i.time_of_day === g.time)
    const picks = []
    for (const r of ranked) {
      if (r.label !== 'SAFE' || ids.includes(r.product.id)) continue
      const full = await getProductIngredients(r.product.id)
      const clashes = await checkProductAgainstRoutine(full, timeItems)
      if (clashes.some((c) => c.severity === 'high' || c.severity === 'medium')) continue
      picks.push(r)
      if (picks.length === 2) break
    }
    advice.suggestions.push({ gap: g, picks })
  }

  if (profile.spf_habit && /rarely|never/.test(lc(profile.spf_habit)) && !have('AM').has('Sunscreen')) {
    advice.tips.push('You told us you rarely use SPF — adding a sunscreen to your morning is the biggest upgrade you can make.')
  }
  return advice
}
