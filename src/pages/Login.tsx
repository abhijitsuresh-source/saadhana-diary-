import { useEffect, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { safeNext, signIn } from '../auth/auth'
import { isConfigured } from '../lib/supabase'
import { Logo } from '../ui/Logo'

export default function Login() {
  const [params] = useSearchParams()
  const auth = useAuth()
  const next = safeNext(params.get('next'))
  const deleted = !!params.get('deleted')
  const [message, setMessage] = useState(deleted ? 'Your account and diary have been deleted.' : '')
  const [bad, setBad] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    document.title = 'Saadhana Diary'
  }, [])
  if (auth.status === 'in' && !deleted) return <Navigate to={next} replace />

  const go = async () => {
    setMessage('')
    setBusy(true)
    try {
      await signIn(next)
    } catch {
      setBad(true)
      setMessage('Could not reach the sign-in service. Check your connection and try again.')
      setBusy(false)
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-md py-xl bg-surface text-on-surface font-body antialiased">
      <div className="w-full max-w-[28rem] flex flex-col gap-lg">
        <div className="text-center flex flex-col items-center gap-xs">
          <Logo size={96} />
          <h1 className="font-headline text-headline-md text-on-surface">Saadhana Diary</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            {isConfigured
              ? 'Your daily practice, kept safe and available on every device.'
              : 'Accounts are not set up yet. You can still use the diary in this browser.'}
          </p>
        </div>
        <article className="bg-surface-container-lowest/85 border border-outline-variant rounded-md p-lg flex flex-col gap-md">
          {isConfigured ? (
            <button
              type="button"
              disabled={busy || auth.status === 'loading'}
              onClick={() => void go()}
              className="px-lg py-sm rounded bg-primary text-on-primary hover:bg-primary/90 transition-colors font-label text-label-lg disabled:opacity-50"
            >
              Continue with Google
            </button>
          ) : (
            <Link to="/" className="px-lg py-sm rounded bg-primary text-on-primary font-label text-label-lg text-center">
              Open Saadhana Diary
            </Link>
          )}
          {(message || !isConfigured) && (
            <p role="status" aria-live="polite" className={`font-body text-body-sm ${bad ? 'text-[#b3261e]' : ''}`}>
              {message || 'Without an account your diary is saved in this browser only.'}
            </p>
          )}
        </article>
        <p className="text-center font-body text-body-sm text-on-surface-variant">
          Your diary is private to your account.{' '}
          <Link className="underline" to="/privacy">
            Privacy Policy
          </Link>{' '}
          ·{' '}
          <Link className="underline" to="/terms">
            Terms
          </Link>
        </p>
      </div>
    </main>
  )
}
