import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { refreshAuth, reauth } from '../auth/session'
import { rememberLastUser } from '../auth/auth'
import { loadPanchang } from '../domain/panchang'
import { isConfigured, rpc } from '../lib/supabase'
import { backgrounds } from './backgrounds'
import { DiaryRuntime } from './runtime'
import type { RuntimeState } from './runtime'

const localStore = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k)
    } catch {
      return null
    }
  },
  set: (k: string, v: string) => {
    localStorage.setItem(k, v)
  },
  remove: (k: string) => {
    try {
      localStorage.removeItem(k)
    } catch {
      /* blocked */
    }
  },
}

export const RuntimeContext = createContext<DiaryRuntime | null>(null)

/** The runtime itself, for actions (update, flush, export...). */
export function useRuntime(): DiaryRuntime {
  const rt = useContext(RuntimeContext)
  if (!rt) throw new Error('useRuntime must be used inside <DiaryProvider>')
  return rt
}

/** The current diary state; re-renders when it changes. */
export function useDiaryState(): RuntimeState {
  const rt = useRuntime()
  return useSyncExternalStore(rt.subscribe, rt.getState)
}

/** Shortcut for screens that only need the diary and the update function. */
export function useDiary() {
  const rt = useRuntime()
  const { diary } = useDiaryState()
  return { diary, update: rt.update }
}

type Boot = { status: 'loading' } | { status: 'ready'; runtime: DiaryRuntime }

/**
 * Loads the signed-in person's diary and the astronomy library together, then shows the app.
 * Renders nothing but `fallback` until the first copy of the diary is ready.
 */
export function DiaryProvider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const auth = useAuth()
  const user = auth.status === 'in' ? auth.user : null
  const [boot, setBoot] = useState<Boot>({ status: 'loading' })

  useEffect(() => {
    if (!user) return
    if (isConfigured) rememberLastUser(user.id)
    const runtime = new DiaryRuntime({
      userId: user.id,
      userName: user.name,
      rpc: isConfigured ? rpc : undefined,
      refreshAuth: isConfigured ? refreshAuth : undefined,
      reauth: isConfigured ? reauth : undefined,
      backgrounds,
      store: localStore,
    })
    let alive = true
    void Promise.all([loadPanchang(), runtime.boot()]).then(() => {
      if (alive) setBoot({ status: 'ready', runtime })
    })

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') runtime.onHidden()
      else void runtime.onVisible()
    }
    const onOnline = () => runtime.onOnline()
    const onPageHide = () => runtime.onPageHide()
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('online', onOnline)
    window.addEventListener('pagehide', onPageHide)
    return () => {
      alive = false
      runtime.stop()
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('pagehide', onPageHide)
    }
  }, [user])

  if (boot.status !== 'ready') return <>{fallback}</>
  return <RuntimeContext.Provider value={boot.runtime}>{children}</RuntimeContext.Provider>
}
