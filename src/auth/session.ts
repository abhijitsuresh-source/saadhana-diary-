import { signIn, token } from './auth'

const REAUTH = 'sadhana-diaries:reauth'

/** Ask Supabase for a fresh token. */
export async function refreshAuth(): Promise<boolean> {
  try {
    await token()
    return true
  } catch {
    return false
  }
}

/**
 * Supabase would not give us a token: go back through sign-in once. If that already happened a moment ago,
 * stop and explain instead of bouncing forever.
 */
export function reauth(): Promise<void> {
  const last = Number(sessionStorage.getItem(REAUTH) || 0)
  if (Date.now() - last < 60000) {
    return Promise.reject(
      Object.assign(new Error('Sign-in keeps failing. Check that Google sign-in is switched on in Supabase (see SETUP.md).'), {
        setup: true,
      }),
    )
  }
  sessionStorage.setItem(REAUTH, String(Date.now()))
  return signIn(location.pathname)
}
