import { hhmm12 } from '../../domain/dates'
import { formatCount } from '../../domain/format'
import { KIND_SHORT } from '../../domain/schedule'
import type { DayLog, Practice, Profile, Sadhana } from '../../domain/types'
import { BTN_SMALL } from '../../ui/classes'
import { Icon } from '../../ui/Icon'

export function PracticeRow({
  sadhana,
  practice,
  log,
  profile,
  onToggle,
  onTime,
  onAdjust,
}: {
  sadhana: Sadhana
  practice: Practice
  log: DayLog | undefined
  profile: Profile
  onToggle: (done: boolean) => void
  onTime: () => void
  onAdjust: () => void
}) {
  const done = log?.status === 'done'
  const skipped = log?.status === 'skipped'
  const count = log ? log.count : practice.target
  const kind = KIND_SHORT[sadhana.kind]
  const status = skipped
    ? 'Skipped today'
    : done
      ? `${count < practice.target ? `Done · ${formatCount(count, practice.unit, profile, true)} of ${formatCount(practice.target, practice.unit, profile, true)}` : `Completed · ${formatCount(count, practice.unit, profile, true)}`} · ${kind}`
      : `Target ${formatCount(practice.target, practice.unit, profile, true)} · ${kind}`
  const time = log?.time || practice.time

  return (
    <div className="py-md first:pt-0 last:pb-0 flex items-center justify-between gap-md">
      <label className="flex items-center gap-md cursor-pointer flex-1 min-w-0">
        <input
          type="checkbox"
          checked={done}
          onChange={(e) => onToggle(e.target.checked)}
          aria-label={practice.name}
          className="w-5 h-5 rounded-full border-outline text-primary focus:ring-primary"
        />
        <div className="min-w-0">
          <span className={`font-body text-body-md block ${skipped ? 'line-through text-on-surface-variant' : 'text-on-surface'}`}>
            {practice.name}
          </span>
          <span className="font-body text-body-sm text-on-surface-variant block">{status}</span>
        </div>
      </label>
      <div className="flex items-center gap-sm shrink-0">
        <button type="button" onClick={onTime} aria-label={`Set time for ${practice.name}`} className={BTN_SMALL}>
          <Icon name="schedule" size={16} />
          <span className="font-body text-body-sm tabular-nums">{time ? hhmm12(time) : 'Add time'}</span>
        </button>
        <span className="font-mono text-mono-md text-on-surface tabular-nums whitespace-nowrap px-sm py-xs rounded bg-surface-container-low">
          {formatCount(skipped ? 0 : count, practice.unit, profile)}
        </span>
        <button type="button" onClick={onAdjust} aria-label={`Adjust count, time, or skip ${practice.name}`} className={BTN_SMALL}>
          <Icon name="tune" size={16} />
          <span className="font-body text-body-sm">Adjust</span>
        </button>
      </div>
    </div>
  )
}
