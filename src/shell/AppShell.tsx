import { Suspense, useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { useDialogs } from '../ui/Dialogs'
import { Background, BackgroundOverrideContext } from '../ui/Background'
import type { BackgroundOverride } from '../ui/Background'
import { SyncChip } from '../ui/SyncChip'
import { useDiaryState, useRuntime } from '../store/DiaryProvider'
import { CityPrompt } from './CityPrompt'
import { Logo } from '../ui/Logo'
import { Header } from './Header'
import { ProfileSetupDialog } from './ProfileSetupDialog'

const ASKED_CITY = 'sadhana-diaries:asked-city'

/** Once the first screen is up, fetch the other screens quietly so moving around feels instant. */
function prefetchScreens() {
  const idle = window.requestIdleCallback ?? ((fn: () => void) => setTimeout(fn, 800))
  idle(() => {
    void import('../pages/Sankalpas')
    void import('../pages/Dates')
    void import('../pages/History')
    void import('../pages/Profile')
  })
}

/** Everything that stays put while moving between screens: the artwork, the header, and the prompts. */
export function AppShell() {
  const rt = useRuntime()
  const { diary, legacy, phase, failure } = useDiaryState()
  const { confirm } = useDialogs()
  const [profileOpen, setProfileOpen] = useState(false)
  const [cityDone, setCityDone] = useState(() => !!sessionStorage.getItem(ASKED_CITY))
  const [preview, setPreview] = useState<BackgroundOverride | null>(null)

  /* Ask for the city once per session, the first time. */
  useEffect(prefetchScreens, [])
  const cityOpen = phase === 'ready' && !diary.profile.location && !cityDone
  const closeCity = () => {
    sessionStorage.setItem(ASKED_CITY, '1')
    setCityDone(true)
  }

  /* A diary saved in this browser before accounts existed: offer to bring it in, once. */
  useEffect(() => {
    if (!legacy) return
    void confirm({
      title: 'Bring in your older diary?',
      message: legacy.empty
        ? 'This browser has a diary saved from before accounts. Add it to your account now?'
        : 'This browser has older diary entries. Merge them into your account? Nothing in your account is overwritten.',
      confirmLabel: 'Add it',
      cancelLabel: 'Not now',
    }).then((yes) => rt.resolveLegacy(yes))
  }, [legacy, confirm, rt])

  if (phase === 'failed' && failure) {
    return (
      <div className="max-w-[460px] mx-auto mt-[20vh] p-xl text-center flex flex-col items-center gap-md">
        <Logo size={56} />
        <p className="font-body text-body-md text-on-surface">{failure.message}</p>
        <button
          type="button"
          className="self-center px-lg py-sm rounded border border-outline bg-surface-container-lowest"
          onClick={() => {
            sessionStorage.removeItem('sadhana-diaries:reauth')
            location.reload()
          }}
        >
          Try again
        </button>
      </div>
    )
  }

  return (
    <div className="relative min-h-screen flex flex-col bg-surface text-on-surface font-body antialiased">
      <Background profile={diary.profile} override={preview} />
      <Header onSetupProfile={() => setProfileOpen(true)} />
      <BackgroundOverrideContext.Provider value={setPreview}>
        <Suspense fallback={<div className="relative z-10 flex-1" />}>
          <Outlet />
        </Suspense>
      </BackgroundOverrideContext.Provider>
      <SyncChip />
      <ProfileSetupDialog key={String(profileOpen)} open={profileOpen} onClose={() => setProfileOpen(false)} />
      <CityPrompt open={cityOpen} onClose={closeCity} />
    </div>
  )
}
