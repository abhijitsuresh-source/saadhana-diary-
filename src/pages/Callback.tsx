import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { finishSignIn, isCallback } from '../auth/auth'
import { isConfigured } from '../lib/supabase'
import { Logo } from '../ui/Logo'

/** Google sends the browser back here after sign-in. Trade the code for tokens, then open the diary. */
export default function Callback() {
  const [target, setTarget] = useState<string | null>(null)
  const [error, setError] = useState('')
  const valid = isConfigured && isCallback()

  useEffect(() => {
    if (!valid) return
    finishSignIn().then(setTarget, (e) => {
      console.error(e)
      setError('Sign-in could not be completed. ' + (navigator.onLine ? 'Please try again.' : 'You appear to be offline.'))
    })
  }, [valid])

  if (!valid) return <Navigate to="/login" replace />
  if (target) return <Navigate to={target} replace />
  return (
    <main className="min-h-screen flex items-center justify-center px-md bg-surface text-on-surface font-body antialiased">
      <div className="text-center flex flex-col items-center gap-sm max-w-[28rem]">
        <Logo size={56} />
        <p role="status" className="font-body text-body-md text-on-surface-variant">
          {error || 'Signing you in…'}
        </p>
        {error && (
          <Link to="/login" className="font-body text-body-sm text-primary underline">
            Back to sign in
          </Link>
        )}
      </div>
    </main>
  )
}
