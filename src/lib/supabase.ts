import { createClient } from '@supabase/supabase-js'
import type { Rpc } from '../sync'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** The one Supabase client, or null in local mode (no accounts, data stays in this browser). */
export const supabase =
  url && key
    ? createClient(url, key, { auth: { flowType: 'pkce', detectSessionInUrl: false, persistSession: true, autoRefreshToken: true } })
    : null

export const isConfigured = supabase !== null

export const siteOrigin = ((import.meta.env.VITE_SITE_URL as string | undefined) || location.origin).replace(/\/$/, '')

export const BACKGROUNDS = 'backgrounds'

/** supabase-js reports problems as values, but guard against a thrown error too. */
export const rpc: Rpc = async (name, args) => {
  if (!supabase) return { data: null, error: { message: 'Accounts are not set up' }, status: 0 }
  try {
    const res = await supabase.rpc(name, args as Record<string, unknown>)
    return { data: res.data, error: res.error ? { message: res.error.message, code: res.error.code } : null, status: res.status }
  } catch (e) {
    const err = e as { message?: string; code?: string }
    return { data: null, error: { message: err.message, code: err.code ?? '' }, status: 0 }
  }
}
