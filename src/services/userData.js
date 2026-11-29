// User-owned data: profile, routine, shelf, photo check-ins.
// All tables are RLS-protected (owner-only, keyed to auth.uid()).
import { supabase } from '../lib/supabase'
import { computeShelfStatus as computeStatus, toISODate } from './shelfLife'

const PENDING_KEY = 'skinwise_pending_profile'

// ---------- profile ----------

export async function getProfile(userId) {
  const { data, error } = await supabase.from('users').select('*').eq('id', userId).maybeSingle()
  if (error) throw error
  return data
}

export async function saveProfile(userId, profile) {
  const { error } = await supabase.from('users').upsert({ id: userId, ...profile }, { onConflict: 'id' })
  if (error) throw error
}

// Quiz completion = the site's primary signup.
// If email confirmation is enabled there is no session yet; stash the profile
// locally and flush it on first SIGNED_IN.
export async function signUpWithProfile({ email, password, profile, treatments = [], routineProductIds = [], badProductIds = [], goodProductIds = [] }) {
  const { data, error } = await supabase.auth.signUp({ email, password })
  if (error) throw error

  const payload = { profile, treatments, routineProductIds, badProductIds, goodProductIds }
  if (data.session) {
    await writeProfilePayload(data.session.user.id, payload)
    return { session: data.session, needsConfirmation: false }
  }
  localStorage.setItem(PENDING_KEY, JSON.stringify(payload))
  return { session: null, needsConfirmation: true }
}

export async function writeProfilePayload(userId, { profile, treatments, routineProductIds, badProductIds = [], goodProductIds = [] }) {
  await saveProfile(userId, { ...profile, email: profile.email ?? undefined })

  // Quiz answers about past products → feedback rows (bad wins if listed in both).
  const fb = [
    ...goodProductIds.filter((id) => !badProductIds.includes(id)).map((id) => ({ product_id: id, verdict: 'good' })),
    ...badProductIds.map((id) => ({ product_id: id, verdict: 'bad' })),
  ]
  if (fb.length) {
    await supabase.from('product_feedback').upsert(fb.map((f) => ({ ...f, user_id: userId, reason: 'quiz' })), { onConflict: 'user_id,product_id' })
  }

  if (treatments?.length) {
    await supabase.from('user_treatments').insert(
      treatments.map((t) => ({ user_id: userId, treatment_name: t, prescribed_by: 'dermatologist' }))
    )
  }
  // Stage-5 go-to products seed both the routine and the shelf.
  if (routineProductIds?.length) {
    await supabase.from('user_routine').insert(
      routineProductIds.map((pid, i) => ({ user_id: userId, product_id: pid, time_of_day: 'AM', step_order: i + 1 }))
    )
    await supabase.from('user_shelf').insert(
      routineProductIds.map((pid) => ({ user_id: userId, product_id: pid, opened_on: new Date().toISOString().slice(0, 10) }))
    )
  }
}

export async function flushPendingProfile(userId) {
  const raw = localStorage.getItem(PENDING_KEY)
  if (!raw) return false
  try {
    await writeProfilePayload(userId, JSON.parse(raw))
    localStorage.removeItem(PENDING_KEY)
    return true
  } catch (e) {
    console.error('Failed to flush pending profile', e)
    return false
  }
}

// Re-taking the quiz while signed in: update answers + past-product feedback only.
export async function updateProfileFromQuiz(userId, { profile, treatments = [], badProductIds = [], goodProductIds = [] }) {
  const { email, ...rest } = profile
  await writeProfilePayload(userId, { profile: rest, treatments: [], routineProductIds: [], badProductIds, goodProductIds })
  if (treatments.length) {
    const { data: existing } = await supabase.from('user_treatments').select('treatment_name').eq('user_id', userId)
    const have = new Set((existing ?? []).map((t) => t.treatment_name.toLowerCase()))
    const fresh = treatments.filter((t) => !have.has(t.toLowerCase()))
    if (fresh.length) await supabase.from('user_treatments').insert(fresh.map((t) => ({ user_id: userId, treatment_name: t, prescribed_by: 'dermatologist' })))
  }
}

// ---------- product feedback ("didn't suit me") ----------

export const FEEDBACK_REASONS = ['breakout', 'irritation', 'too greasy', 'too drying', 'white cast', 'no results', 'other']

export async function getFeedback(userId) {
  const { data, error } = await supabase
    .from('product_feedback')
    .select('product_id, verdict, reason, created_at, product:products(id, name, brand:brands(name))')
    .eq('user_id', userId)
  if (error) throw error
  return data ?? []
}

export async function setFeedback(userId, productId, verdict, reason = null) {
  const { error } = await supabase
    .from('product_feedback')
    .upsert({ user_id: userId, product_id: productId, verdict, reason }, { onConflict: 'user_id,product_id' })
  if (error) throw error
}

export async function clearFeedback(userId, productId) {
  const { error } = await supabase.from('product_feedback').delete().eq('user_id', userId).eq('product_id', productId)
  if (error) throw error
}

// ---------- routine (Skin Garden) ----------

const ROUTINE_FIELDS = 'id, product_id, time_of_day, step_order, added_on, product:products(id, name, category, price_inr, brand:brands(name))'

export async function getRoutine(userId) {
  const { data, error } = await supabase
    .from('user_routine')
    .select(ROUTINE_FIELDS)
    .eq('user_id', userId)
    .order('step_order', { ascending: true })
  if (error) throw error
  return data ?? []
}

export async function addRoutineItem(userId, productId, timeOfDay, stepOrder) {
  const { data, error } = await supabase
    .from('user_routine')
    .insert({ user_id: userId, product_id: productId, time_of_day: timeOfDay, step_order: stepOrder })
    .select(ROUTINE_FIELDS)
    .single()
  if (error) throw error
  return data
}

export async function removeRoutineItem(id) {
  const { error } = await supabase.from('user_routine').delete().eq('id', id)
  if (error) throw error
}

export async function reorderRoutine(items) {
  await Promise.all(
    items.map((item, i) =>
      supabase.from('user_routine').update({ step_order: i + 1 }).eq('id', item.id)
    )
  )
}

// ---------- shelf (Product Museum) ----------

const SHELF_FIELDS = 'id, product_id, purchased_on, opened_on, mfd, expiry_date, calculated_expires, status, product:products(id, name, category, price_inr, pao_months, pao_heat_adjusted, brand:brands(name))'

const withStatus = (item, city) => ({ ...item, ...computeStatus(item, city) })

// Keep the database copy of the computed expiry fresh (best-effort; the page also recomputes live).
async function saveComputed(item, city) {
  const s = computeStatus(item, city)
  await supabase
    .from('user_shelf')
    .update({
      calculated_expires: s.expires ? toISODate(s.expires) : null,
      status: s.status === 'unopened' ? 'good' : s.status,
    })
    .eq('id', item.id)
}

export async function getShelf(userId, city = null) {
  const { data, error } = await supabase
    .from('user_shelf')
    .select(SHELF_FIELDS)
    .eq('user_id', userId)
    .order('id', { ascending: true })
  if (error) throw error
  return (data ?? []).map((item) => withStatus(item, city))
}

// openedOn = null means "bought, not opened yet" — the clock starts when the user opens it.
export async function addShelfItem(userId, productId, openedOn = null, { purchasedOn = null, expiryDate = null, city = null } = {}) {
  const { data, error } = await supabase
    .from('user_shelf')
    .insert({ user_id: userId, product_id: productId, opened_on: openedOn, purchased_on: purchasedOn, expiry_date: expiryDate })
    .select(SHELF_FIELDS)
    .single()
  if (error) throw error
  await saveComputed(data, city)
  return withStatus(data, city)
}

// Change any of: purchasedOn, openedOn, expiryDate (e.g. "I opened it today").
export async function setShelfDates(id, dates, city = null) {
  const patch = {}
  if ('purchasedOn' in dates) patch.purchased_on = dates.purchasedOn || null
  if ('openedOn' in dates) patch.opened_on = dates.openedOn || null
  if ('expiryDate' in dates) patch.expiry_date = dates.expiryDate || null
  const { data, error } = await supabase.from('user_shelf').update(patch).eq('id', id).select(SHELF_FIELDS).single()
  if (error) throw error
  await saveComputed(data, city)
  return withStatus(data, city)
}

export async function removeShelfItem(id) {
  const { error } = await supabase.from('user_shelf').delete().eq('id', id)
  if (error) throw error
}

// ---------- photo check-ins (private bucket) ----------

export async function uploadCheckin(userId, file, notes = '') {
  const stamp = Date.now()
  const ext = (file.name?.split('.').pop() || 'jpg').toLowerCase()
  const path = `${userId}/${stamp}.${ext}`
  const { error: upErr } = await supabase.storage.from('progress-photos').upload(path, file, { upsert: false })
  if (upErr) throw upErr
  const { data, error } = await supabase
    .from('progress_photos')
    .insert({ user_id: userId, photo_url: path, notes })
    .select('*')
    .single()
  if (error) throw error
  return data
}

export async function listCheckins(userId) {
  const { data, error } = await supabase
    .from('progress_photos')
    .select('*')
    .eq('user_id', userId)
    .order('taken_on', { ascending: false })
    .order('id', { ascending: false })
  if (error) throw error
  const rows = data ?? []
  // Private bucket: mint short-lived signed URLs for display.
  const withUrls = await Promise.all(
    rows.map(async (row) => {
      const { data: signed } = await supabase.storage.from('progress-photos').createSignedUrl(row.photo_url, 3600)
      return { ...row, signedUrl: signed?.signedUrl ?? null }
    })
  )
  return withUrls
}
