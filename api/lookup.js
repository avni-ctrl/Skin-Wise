// POST /api/lookup  { productId }
// Finds a product's real ingredient list on the web (once), saves it, and returns a status.
//   ready        → ingredients are in the database (fetched now or earlier)
//   in_progress  → another visitor triggered the same lookup a moment ago; poll again
//   not_found    → no trustworthy list found (we retry after a cooldown)
//   busy         → daily lookup budget used up
//   unavailable  → server is not configured (missing keys)
import { serviceClient, readBody } from '../server/lib/db.js'
import { lookupAndSave } from '../server/lib/lookupProduct.js'

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ status: 'error', message: 'POST only' })

  const productId = Number(readBody(req).productId)
  if (!Number.isInteger(productId) || productId <= 0) return res.status(400).json({ status: 'error', message: 'productId required' })

  const db = serviceClient()
  if (!db || !process.env.ANTHROPIC_API_KEY) return res.status(503).json({ status: 'unavailable' })

  try {
    const { data: product, error } = await db
      .from('products')
      .select('id, name, category, ingredients_status, ingredients_fetched_at, brand:brands(name)')
      .eq('id', productId)
      .maybeSingle()
    if (error) throw error
    if (!product) return res.status(404).json({ status: 'error', message: 'unknown product' })

    const result = await lookupAndSave(db, product)
    if (result.status === 'error') return res.status(502).json({ status: 'error' })
    return res.json(result)
  } catch (e) {
    console.error('lookup failed', productId, e?.message ?? e)
    return res.status(502).json({ status: 'error' })
  }
}
