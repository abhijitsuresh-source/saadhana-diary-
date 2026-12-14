import { daysInMonth, longDate, monthYear, shiftMonth, weekdayOfFirst } from '../domain/dates'
import type { ISODate } from '../domain/types'

export interface DayStatus {
  /** 'missed' paints the day; anything else is only used in the spoken label. */
  name?: string
  /** Colour class for the small dot under the number, e.g. 'bg-primary'. */
  dot?: string
  /** Fade the day out (used when a filter is on). */
  dim?: boolean
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** ‹ December 2026 › */
export function MonthNav({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  const btn = 'px-sm rounded border border-outline-variant text-on-surface-variant hover:bg-surface-container-low'
  return (
    <span className="flex items-center gap-sm font-body text-body-sm text-on-surface-variant shrink-0">
      <button type="button" aria-label="Previous month" className={btn} onClick={() => onChange(shiftMonth(month, -1))}>
        ‹
      </button>
      <span>{monthYear(month + '-01')}</span>
      <button type="button" aria-label="Next month" className={btn} onClick={() => onChange(shiftMonth(month, 1))}>
        ›
      </button>
    </span>
  )
}

/** A month of days with a dot, a missed highlight and a selected day. */
export function MonthCalendar({
  month,
  selected,
  today,
  statusOf,
  onSelect,
  cellClass = 'h-9',
}: {
  /** Height of each day, e.g. 'h-11'. */
  cellClass?: string
  month: string
  selected: ISODate
  today: ISODate
  statusOf: (d: ISODate) => DayStatus
  onSelect: (d: ISODate) => void
}) {
  const blanks = weekdayOfFirst(month)
  const days = Array.from({ length: daysInMonth(month) }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)

  return (
    <div>
      <div className="grid grid-cols-7 text-center gap-xs" aria-hidden="true">
        {WEEKDAYS.map((w) => (
          <span key={w} className="font-body text-body-sm text-on-surface-variant">
            {w}
          </span>
        ))}
      </div>
      <div role="group" aria-label={monthYear(month + '-01')} className="grid grid-cols-7 gap-xs text-center mt-xs">
        {Array.from({ length: blanks }, (_, i) => (
          <span key={'b' + i} />
        ))}
        {days.map((d) => {
          const st = statusOf(d)
          const isSelected = d === selected
          const missed = st.name === 'missed'
          const tone = isSelected
            ? 'bg-primary text-on-primary'
            : missed
              ? 'bg-tertiary-container/70 text-on-tertiary-container hover:bg-tertiary-container'
              : `${d > today ? 'text-on-surface-variant' : 'text-on-surface'} hover:bg-surface-container-low ${d === today ? 'border border-primary' : ''}`
          const dot = isSelected && st.dot ? 'bg-on-primary' : (st.dot ?? 'bg-transparent')
          return (
            <button
              key={d}
              type="button"
              aria-pressed={isSelected}
              aria-label={longDate(d) + (st.name ? ', ' + st.name : '')}
              onClick={() => onSelect(d)}
              className={`${cellClass} rounded flex flex-col items-center justify-center ${tone} ${st.dim ? 'opacity-30' : ''}`}
            >
              <span className="font-mono text-mono-md tabular-nums">{Number(d.slice(8))}</span>
              <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
            </button>
          )
        })}
      </div>
    </div>
  )
}
