// Ranked "best for my skin" search: reads the product library, scores every product's
// ingredient list against the user's profile (same engine as Formula Lab) and sorts.
import { supabase } from '../lib/supabase'
import { scoreFormula } from './scoring'

const USABLE = ['auto', 'verified', 'estimated']
const FIELDS = 'id, name, category, price_inr, ingredients_status, brand:brands(id, name)'

export { SKIN_TYPES, CONCERNS, CATEGORY_WORDS, KEY_INGREDIENTS, parseIntent } from './searchIntent'

let poolCache = null
export async function loadPool() {
  if (poolCache) return poolCache
  const { data, error } = await supabase.from('products').select(FIELDS).in('ingredients_status', USABLE).limit(1500)
  if (error) throw error
  poolCache = data ?? []
  return poolCache
}
export const clearPool = () => { poolCache = null }

const ingCache = new Map()
async function loadIngredients(ids) {
  const need = ids.filter((id) => !ingCache.has(id))
  for (let i = 0; i < need.length; i += 20) {
    const chunk = need.slice(i, i + 20)
    const { data, error } = await supabase
      .from('product_ingredients')
      .select('product_id, position_in_list, ingredient:ingredients(*)')
      .in('product_id', chunk)
      .order('position_in_list', { ascending: true })
      .limit(1000)
    if (error) throw error
    for (const id of chunk) ingCache.set(id, [])
    for (const r of data ?? []) ingCache.get(r.product_id)?.push({ ...r.ingredient, position: r.position_in_list })
  }
  return ingCache
}

// filters: { category, words[], brand, maxPrice, keyIngredient }  profile: effective profile used for scoring
export async function rankProducts({ filters = {}, profile = null, limit = 60 }) {
  const pool = await loadPool()
  let list = pool
  if (filters.category) list = list.filter((p) => p.category === filters.category)
  if (filters.brand) list = list.filter((p) => p.brand?.name === filters.brand)
  if (filters.maxPrice) list = list.filter((p) => p.price_inr == null || p.price_inr <= filters.maxPrice)
  if (filters.words?.length) {
    list = list.filter((p) => {
      const hay = ` ${norm(`${p.brand?.name ?? ''} ${p.name}`)} `
      return filters.words.every((w) => hay.includes(w))
    })
  }
  if (!list.length) return []
  const ings = await loadIngredients(list.map((p) => p.id))
  const rows = []
  for (const p of list) {
    const ingredients = ings.get(p.id) ?? []
    if (ingredients.length < 3) continue
    if (filters.keyIngredient) {
      const k = filters.keyIngredient.toLowerCase()
      if (!ingredients.some((i) => String(i.inci_name).toLowerCase().includes(k))) continue
    }
    const s = scoreFormula({ ingredients, profile })
    rows.push({ product: p, ...s, ingredientCount: ingredients.length })
  }
  const rank = { SAFE: 0, CAUTION: 1, AVOID: 2 }
  rows.sort((a, b) => rank[a.label] - rank[b.label] || b.score - a.score)
  return rows.slice(0, limit)
}
