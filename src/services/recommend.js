// Browser side of /api/recommend — the personal routine built by the SkinWise brain.
import { supabase } from '../lib/supabase'

export async function fetchRoutine({ refresh = false, swapStep = null } = {}) {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('Sign in to see your routine.')
  const res = await fetch('/api/recommend', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ refresh, swapStep }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error ?? 'Could not build your routine right now.')
  return body
}
