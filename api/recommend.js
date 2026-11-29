// POST /api/recommend   Authorization: Bearer <supabase access token>
// body: {}                         → return the saved routine, or build one if the profile changed
//       { refresh: true }           → rebuild from scratch
//       { swapStep: 'sunscreen' }   → rebuild only that step (after "didn't suit me")
import { createHash } from 'node:crypto'
import { serviceClient, readBody } from '../server/lib/db.js'
import { buildRoutine, loadContext } from '../server/lib/recommend.js'

const PROFILE_KEYS = ['skin_type', 'midday_feel', 'skin_concerns', 'known_allergens', 'genetic_history', 'city', 'spf_habit',
  'reactivity', 'breakout_pattern', 'texture_pref', 'finish_pref', 'routine_effort', 'budget_max_inr', 'is_on_treatment']

function hashOf(ctx) {
  const p = Object.fromEntries(PROFILE_KEYS.map((k) => [k, ctx.profile?.[k] ?? null]))
  const fb = ctx.feedback.map((f) => `${f.product_id}:${f.verdict}`).sort()
  const rules = ctx.rules.length
  return createHash('sha256').update(JSON.stringify({ p, fb, t: [...ctx.treatments].sort(), rules, v: 1 })).digest('hex').slice(0, 24)
}

// Hide internal fields from the browser.
const publicView = (r) => r && ({ ...r, steps: r.steps.map(({ ingredient_ids, ...s }) => s) })

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' })

  const db = serviceClient()
  if (!db) return res.status(503).json({ error: 'unavailable' })

  const token = String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, '')
  if (!token) return res.status(401).json({ error: 'sign in first' })
  const { data: auth, error: authErr } = await db.auth.getUser(token)
  if (authErr || !auth?.user) return res.status(401).json({ error: 'sign in first' })
  const userId = auth.user.id

  const body = readBody(req)
  const swapStep = typeof body.swapStep === 'string' ? body.swapStep.slice(0, 30) : null

  try {
    const ctx = await loadContext(db, userId)
    if (!ctx.profile?.skin_type) return res.status(400).json({ error: 'take the skin quiz first' })
    const hash = hashOf(ctx)

    const { data: cached } = await db.from('user_recommendations').select('profile_hash, routine, created_at').eq('user_id', userId).maybeSingle()

    if (!body.refresh && !swapStep && cached?.profile_hash === hash) {
      return res.json({ routine: publicView(cached.routine), cached: true, built_at: cached.created_at })
    }

    let routine
    if (swapStep && cached?.routine?.steps?.some((s) => s.id === swapStep)) {
      const part = await buildRoutine(db, ctx, { onlyStepId: swapStep, keep: cached.routine, lookupBudget: 2 })
      if (!part) return res.status(400).json({ error: 'unknown step' })
      routine = {
        ...cached.routine,
        steps: cached.routine.steps.map((s) => (s.id === swapStep ? part.steps[0] : s)),
        conflicts: part.conflicts,
      }
    } else {
      routine = await buildRoutine(db, ctx)
    }

    const builtAt = new Date().toISOString()
    await db.from('user_recommendations').upsert({ user_id: userId, profile_hash: hash, routine, created_at: builtAt }, { onConflict: 'user_id' })
    return res.json({ routine: publicView(routine), cached: false, built_at: builtAt })
  } catch (e) {
    console.error('recommend failed', userId, e?.message ?? e)
    return res.status(502).json({ error: 'could not build a routine right now' })
  }
}
