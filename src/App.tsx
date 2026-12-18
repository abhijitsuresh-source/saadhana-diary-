import { lazy } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import { EntryHost } from './entry/EntryHost'
import { LockGate } from './shell/LockGate'
import { AppShell } from './shell/AppShell'
import { DiaryProvider } from './store/DiaryProvider'
import { DialogProvider } from './ui/Dialogs'
import { Splash } from './ui/Splash'
import type { ReactNode } from 'react'
import Today from './pages/Today'

const Sankalpas = lazy(() => import('./pages/Sankalpas'))
const Dates = lazy(() => import('./pages/Dates'))
const History = lazy(() => import('./pages/History'))
const Profile = lazy(() => import('./pages/Profile'))
const Login = lazy(() => import('./pages/Login'))
const Callback = lazy(() => import('./pages/Callback'))
const Privacy = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Privacy })))
const Terms = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Terms })))

function RequireAuth({ children }: { children: ReactNode }) {
  const auth = useAuth()
  const { pathname } = useLocation()
  if (auth.status === 'loading') return <Splash />
  if (auth.status === 'out') return <Navigate to={`/login?next=${encodeURIComponent(pathname)}`} replace />
  return <>{children}</>
}

/** Old addresses (from the multi-page site) keep working. */
const LEGACY: [string, string][] = [
  ['/index.html', '/'],
  ['/sankalpas.html', '/sankalpas'],
  ['/dates.html', '/dates'],
  ['/history.html', '/history'],
  ['/profile.html', '/profile'],
  ['/new-entry.html', '/'],
  ['/login.html', '/login'],
  ['/privacy.html', '/privacy'],
  ['/terms.html', '/terms'],
]

export default function App() {
  return (
    <AuthProvider>
      <DialogProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          {/* The sign-in return address stays /callback.html so nothing needs changing in Supabase or Google. */}
          <Route path="/callback.html" element={<Callback />} />
          <Route path="/callback" element={<Callback />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />
          {LEGACY.map(([from, to]) => (
            <Route key={from} path={from} element={<Navigate to={to} replace />} />
          ))}
          <Route
            element={
              <RequireAuth>
                <DiaryProvider fallback={<Splash />}>
                  <LockGate>
                    <EntryHost>
                      <AppShell />
                    </EntryHost>
                  </LockGate>
                </DiaryProvider>
              </RequireAuth>
            }
          >
            <Route index element={<Today />} />
            <Route path="sankalpas" element={<Sankalpas />} />
            <Route path="dates" element={<Dates />} />
            <Route path="history" element={<History />} />
            <Route path="profile" element={<Profile />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </DialogProvider>
    </AuthProvider>
  )
}
