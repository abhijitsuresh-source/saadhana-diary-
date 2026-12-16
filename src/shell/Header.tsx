import { NavLink, useNavigate } from 'react-router-dom'
import { useEntry } from '../entry/EntryHost'
import { useDiary } from '../store/DiaryProvider'
import { Icon } from '../ui/Icon'
import { Logo } from '../ui/Logo'

const NAV = [
  { to: '/', label: 'Today', end: true },
  { to: '/sankalpas', label: 'Sankalpas' },
  { to: '/dates', label: 'Dates' },
  { to: '/history', label: 'History' },
]

export function Header({ onSetupProfile }: { onSetupProfile: () => void }) {
  const entry = useEntry()
  const navigate = useNavigate()
  const { diary } = useDiary()

  return (
    <header className="sticky top-0 z-20 bg-surface/80 backdrop-blur-sm border-b border-outline-variant">
      <div className="max-w-6xl mx-auto px-xl py-md flex items-center justify-between gap-lg">
        <div className="flex items-center gap-2xl min-w-0">
          <NavLink to="/" aria-label="Saadhana Diary, Today" className="flex items-center gap-sm shrink-0">
            <Logo size={36} />
            <span className="font-headline text-headline-md text-on-surface">Saadhana Diary</span>
          </NavLink>
          <nav aria-label="Primary navigation" className="flex items-center gap-sm overflow-x-auto">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  `px-md py-xs rounded font-label text-label-lg transition-colors ${isActive ? 'bg-primary-soft text-on-primary-soft' : 'text-on-surface-variant hover:bg-surface-container-low'}`
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-sm shrink-0">
          <button
            type="button"
            onClick={() => entry.open()}
            className="shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-xs px-lg py-sm rounded bg-primary text-on-primary hover:bg-primary/90 transition-colors"
          >
            <Icon name="add" />
            <span className="font-label text-label-lg">New entry</span>
          </button>
          {/* A profile that is already filled in opens the full page; the popup is only for first-time setup. */}
          <button
            type="button"
            aria-label="Open sadhak profile"
            onClick={() => (diary.profile.name ? navigate('/profile') : onSetupProfile())}
            className="w-9 h-9 rounded-full bg-surface-container-low border border-outline-variant text-on-surface hover:bg-surface-container transition-colors inline-flex items-center justify-center shrink-0"
          >
            <Icon name="person" size={20} />
          </button>
        </div>
      </div>
    </header>
  )
}
