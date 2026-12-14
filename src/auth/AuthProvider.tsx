import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { isConfigured, supabase } from '../lib/supabase'
import { currentUser } from './auth'
import type { User } from './auth'

type AuthState = { status: 'loading' } | { status: 'out' } | { status: 'in'; user: User }
const LOCAL_USER: User = { id: 'local', email: '', name: '' }

const Ctx = createContext<AuthState>({ status: 'loading' })
export const useAuth = (): AuthState => useContext(Ctx)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(isConfigured ? { status: 'loading' } : { status: 'in', user: LOCAL_USER })

  useEffect(() => {
    if (!supabase) return
    let alive = true
    void currentUser().then((u) => {
      if (alive) setState(u ? { status: 'in', user: u } : { status: 'out' })
    })
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') setState({ status: 'out' })
    })
    return () => {
      alive = false
      data.subscription.unsubscribe()
    }
  }, [])

  const value = useMemo(() => state, [state])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
