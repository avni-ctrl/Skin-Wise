// findDupes — ranks other products in our database by how closely they copy the searched product's formula.
// Candidates: products sharing its ingredients PLUS products of the same type (so a sunscreen with different
// UV filters is still considered). Real Supabase rows only; the match % comes from dupeMatch.js.
import { supabase } from '../lib/supabase'
import { getProduct, getProductIngredients } from './catalog'
import { matchPercent } from './dupeMatch'

const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n))

export async function findDupes(productId, limit = 20) {
  const [target, targetIngredients] = await Promise.all([getProduct(productId), getProductIngredients(productId)])

  const targetIds = targetIngredients.map((i) => i.id)
  if (!targetIds.length) return { target, targetIngredients, dupes: [] }
  const activeIds = new Set(targetIngredients.filter((i) => i.is_active).map((i) => i.id))

  // 1) products sharing ingredients (actives weighted 3x) …
  const { data: rows, error } = await supabase
    .from('product_ingredients')
    .select('product_id, ingredient_id')
    .in('ingredient_id', targetIds)
    .neq('product_id', productId)
    .limit(5000)
  if (error) throw error
  const overlap = new Map()
  for (const r of rows ?? []) overlap.set(r.product_id, (overlap.get(r.product_id) ?? 0) + (activeIds.has(r.ingredient_id) ? 3 : 1))
  const pool = new Set([...overlap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 90).map(([id]) => id))

  // 2) … plus products of the same type, so different-but-equivalent actives are not missed.
  if (target.category) {
    const { data: sameType } = await supabase.from('products').select('id').eq('category', target.category).neq('id', productId).limit(160)
    for (const p of sameType ?? []) pool.add(p.id)
  }
  if (!pool.size) return { target, targetIngredients, dupes: [] }

  const ids = [...pool]
  const [products, ingredientRows] = await Promise.all([
    Promise.all(
      chunk(ids, 80).map((c) =>
        supabase
          .from('products')
          .select('id, name, category, price_inr, ingredients_status, ingredient_quality_score, hype_score, brand:brands(name)')
          .in('id', c)
          .then((r) => {
            if (r.error) throw r.error
            return r.data ?? []
          })
      )
    ).then((parts) => parts.flat()),
    Promise.all(
      chunk(ids, 15).map((c) =>
        supabase
          .from('product_ingredients')
          .select('product_id, ingredient:ingredients(id, inci_name)')
          .in('product_id', c)
          .limit(2000)
          .then((r) => {
            if (r.error) throw r.error
            return r.data ?? []
          })
      )
    ).then((parts) => parts.flat()),
  ])

  const byProduct = new Map()
  for (const r of ingredientRows) if (r.ingredient) (byProduct.get(r.product_id) ?? byProduct.set(r.product_id, []).get(r.product_id)).push(r.ingredient)
  const targetById = new Map(targetIngredients.map((i) => [i.id, i]))

  const dupes = products
    .filter((p) => (byProduct.get(p.id) ?? []).length >= 3)
    .map((p) => {
      const theirs = byProduct.get(p.id)
      const sameCategory = Boolean(p.category && target.category && p.category === target.category)
      const { percent, similarActives, missingActives } = matchPercent(targetIngredients, theirs, { sameCategory })
      const shared = theirs.map((i) => targetById.get(i.id)).filter(Boolean)
      return {
        sameCategory,
        product: p,
        compatibility: percent,
        similarActives,
        missingActives,
        sharedIngredients: shared,
        sharedActives: shared.filter((i) => i.is_active),
        estimated: p.ingredients_status === 'estimated',
        cheaper: p.price_inr != null && target.price_inr != null ? p.price_inr < target.price_inr : null,
        savings: p.price_inr != null && target.price_inr != null ? target.price_inr - p.price_inr : null,
      }
    })
    .filter((d) => d.sameCategory && d.compatibility >= 10)
    .sort((a, b) => b.compatibility - a.compatibility || (a.product.price_inr ?? Infinity) - (b.product.price_inr ?? Infinity))
    .slice(0, limit)

  return { target, targetIngredients, dupes }
}
