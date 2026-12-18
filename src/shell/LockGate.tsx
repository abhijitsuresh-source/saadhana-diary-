import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { checkPasscode, lockOf } from '../auth/lock'
import { signOutFlow } from '../store/account'
import { useDiary, useRuntime } from '../store/DiaryProvider'
import { BTN_PRIMARY, BTN_SECONDARY, INPUT } from '../ui/classes'
import { Logo } from '../ui/Logo'

interface Api {
  /** True when a passcode is set. */
  enabled: boolean
  lock: () => void
}
const Ctx = createContext<Api>({ enabled: false, lock: () => {} })
export const useLock = (): Api => useContext(Ctx)

/**
 * When a passcode is set, nothing of the diary is drawn until it is entered. The diary locks again when the page
 * is reopened, and after the chosen minutes without use. Wrap this around the screens, inside the diary provider.
 */
export function LockGate({ children }: { children: ReactNode }) {
  const { diary } = useDiary()
  const setting = lockOf(diary.profile)
  const [unlocked, setUnlocked] = useState(false)
  const last = useRef(Date.now())
  const enabled = !!setting
  const open = !enabled || unlocked
  const lock = useCallback(() => setUnlocked(false), [])

  /* Count inactivity; lock when the limit passes, and straight away if the tab was hidden for longer than the limit. */
  const minutes = setting?.minutes ?? 0
  useEffect(() => {
    if (!enabled || !unlocked || !minutes) return
    const touch = () => {
      last.current = Date.now()
    }
    const check = () => {
      if (Date.now() - last.current > minutes * 60_000) setUnlocked(false)
    }
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const
    events.forEach((e) => window.addEventListener(e, touch, { passive: true, capture: true }))
    const timer = setInterval(check, 15_000)
    document.addEventListener('visibilitychange', check)
    touch()
    return () => {
      events.forEach((e) => window.removeEventListener(e, touch, { capture: true }))
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [enabled, unlocked, minutes])

  const api = useMemo(() => ({ enabled, lock }), [enabled, lock])
  if (!open) return <LockScreen setting={setting!} onUnlock={() => setUnlocked(true)} />
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}

function LockScreen({ setting, onUnlock }: { setting: NonNullable<ReturnType<typeof lockOf>>; onUnlock: () => void }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const auth = useAuth()
  const rt = useRuntime()
  const navigate = useNavigate()

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const ok = await checkPasscode(code, setting)
    setBusy(false)
    if (ok) onUnlock()
    else {
      setError('That passcode is not right.')
      setCode('')
    }
  }
  const signOut = async () => {
    if (auth.status !== 'in') return
    if (await signOutFlow(rt, auth.user.id, async () => true)) navigate('/login', { replace: true })
  }

  return (
    <main className="min-h-screen bg-surface text-on-surface flex items-center justify-center p-xl">
      <form onSubmit={(e) => void submit(e)} className="w-full max-w-[360px] flex flex-col items-center gap-md text-center">
        <Logo size={56} />
        <h1 className="font-headline text-headline-md">Your diary is locked</h1>
        <label className="w-full text-left">
          <span className="sr-only">Passcode</span>
          <input
            type="password"
            autoFocus
            autoComplete="off"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Passcode"
            className={INPUT}
          />
        </label>
        <span role="alert" className="font-body text-body-sm text-tertiary min-h-5">
          {error}
        </span>
        <button type="submit" disabled={!code || busy} className={`${BTN_PRIMARY} w-full`}>
          {busy ? 'Checking…' : 'Unlock'}
        </button>
        <button type="button" onClick={() => void signOut()} className={BTN_SECONDARY}>
          Sign out
        </button>
      </form>
    </main>
  )
}
