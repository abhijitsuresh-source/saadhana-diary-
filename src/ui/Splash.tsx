import { Logo } from './Logo'

/** Shown while the app starts. The logo fades in after a moment, so a fast start never flashes it. */
export function Splash() {
  return (
    <div className="min-h-screen bg-surface flex items-center justify-center">
      <div className="sd-splash">
        <Logo size={72} label="Saadhana Diary" />
      </div>
    </div>
  )
}
