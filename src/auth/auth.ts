import { siteOrigin, supabase } from '../lib/supabase'

export interface User {
  id: string
  email: string
  name: string
}

const ME = 'sadhana-diaries:me'
const LAST = 'sadhana-diaries:last-user'
const NEXT = 'sadhana-diaries:next'

/** Only our own screens: no open redirect. */
export const SAFE_PATHS = ['/', '/sankalpas', '/dates', '/history', '/profile']
export const safeNext = (n: string | null | undefined): string => (n && SAFE_PATHS.includes(n) ? n : '/')

const read = <T>(k: string): T | null => {
  try {
    return JSON.parse(localStorage.getItem(k) || 'null') as T | null
  } catch {
    return null
  }
}

/** Who is signed in on this device. Falls back to the last known person when offline. */
export async function currentUser(): Promise<User | null> {
  if (!supabase) return null
  const { data, error } = await supabase.auth.getSession()
  const u = data.session?.user
  if (u) {
    const me: User = { id: u.id, email: u.email ?? '', name: (u.user_metadata as { full_name?: string } | undefined)?.full_name ?? '' }
    localStorage.setItem(ME, JSON.stringify(me))
    return me
  }
  if (!navigator.onLine) {
    if (error) {
      const me = read<User>(ME)
      if (me) return me
    }
    const last = read<{ uid?: string }>(LAST) // offline with no stored sign-in: keep using this device's copy
    if (last?.uid) return { id: last.uid, email: '', name: '' }
  }
  return null
}

/** A login token for the database. Throws SD_NO_TOKEN when Supabase will not give one, SD_NETWORK when offline. */
export async function token(): Promise<string> {
  const { data } = supabase ? await supabase.auth.getSession() : { data: { session: null } }
  if (data.session) return data.session.access_token
  const code = navigator.onLine ? 'SD_NO_TOKEN' : 'SD_NETWORK'
  throw Object.assign(new Error(code + ': could not get a login token'), { code })
}

export async function signIn(next: string): Promise<void> {
  if (!supabase) throw new Error('Accounts are not set up')
  sessionStorage.setItem(NEXT, safeNext(next))
  const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: siteOrigin + '/callback.html' } })
  if (error) throw error
}

export const isCallback = (): boolean => !!supabase && new URLSearchParams(location.search).has('code')

let exchanging: Promise<string> | null = null
/** Trade the code Google sent back for tokens. Safe to call twice (React may run effects twice in development). */
export function finishSignIn(): Promise<string> {
  exchanging ??= (async () => {
    if (!supabase) throw new Error('Accounts are not set up')
    const { error } = await supabase.auth.exchangeCodeForSession(new URLSearchParams(location.search).get('code') ?? '')
    if (error) throw error
    const n = sessionStorage.getItem(NEXT)
    sessionStorage.removeItem(NEXT)
    return safeNext(n)
  })()
  return exchanging
}

export async function signOut(): Promise<void> {
  localStorage.removeItem(ME)
  await supabase?.auth.signOut({ scope: 'local' })
}

export const rememberLastUser = (uid: string): void => localStorage.setItem(LAST, JSON.stringify({ uid }))
export const forgetLastUser = (): void => localStorage.removeItem(LAST)
