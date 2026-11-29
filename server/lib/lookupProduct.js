// Finds and saves ONE product's ingredient list from the web, respecting the
// daily budget, the 6-hour retry cooldown and the "someone else is already
// looking this up" claim. Shared by /api/lookup and /api/recommend.
//
// Returns { status: 'ready' | 'in_progress' | 'not_found' | 'busy' | 'error', ... }
import { saveIngredientList } from './saveIngredients.js'
import { findIngredientList } from './webLookup.js'

const COOLDOWN_MS = 6 * 60 * 60 * 1000
const IN_PROGRESS_MS = 90 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

export async function lookupAndSave(db, product, { timeoutMs = 50_000 } = {}) {
  if (['auto', 'verified'].includes(product.ingredients_status)) return { status: 'ready' }
  const previousFetchedAt = product.ingredients_fetched_at ?? null
  let claimed = false
  try {
    // Daily budget guard — every attempt stamps ingredients_fetched_at, so this counts spend.
    const cap = Number(process.env.LOOKUP_DAILY_CAP ?? 150)
    const { count } = await db
      .from('products')
      .select('id', { count: 'exact', head: true })
      .gte('ingredients_fetched_at', new Date(Date.now() - DAY_MS).toISOString())
    if ((count ?? 0) >= cap) return { status: 'busy' }

    // Claim the lookup atomically so two visitors don't pay for the same search.
    const cutoff = new Date(Date.now() - COOLDOWN_MS).toISOString()
    const { data: claim, error: claimErr } = await db
      .from('products')
      .update({ ingredients_fetched_at: new Date().toISOString() })
      .eq('id', product.id)
      .or(`ingredients_fetched_at.is.null,ingredients_fetched_at.lt.${cutoff}`)
      .select('id')
    if (claimErr) throw claimErr
    if (!claim?.length) {
      const age = previousFetchedAt ? Date.now() - new Date(previousFetchedAt).getTime() : Infinity
      return { status: age < IN_PROGRESS_MS ? 'in_progress' : 'not_found' }
    }
    claimed = true

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    let found
    try {
      found = await findIngredientList(
        { brand: product.brand?.name ?? '', name: product.name, category: product.category },
        { signal: controller.signal }
      )
    } finally {
      clearTimeout(timer)
    }
    if (!found.found) return { status: 'not_found' }

    const saved = await saveIngredientList(db, product.id, found.ingredients_raw, found.source_url)
    if (!saved.ok) return { status: 'not_found' }
    return { status: 'ready', ingredientCount: saved.ingredientCount, unknownAdded: saved.unknownAdded }
  } catch (e) {
    console.error('lookup failed', product.id, e?.message ?? e)
    // An outage on our side (or our own timeout) shouldn't lock the product out for six hours.
    if (claimed) await db.from('products').update({ ingredients_fetched_at: previousFetchedAt }).eq('id', product.id)
    return { status: 'error' }
  }
}
