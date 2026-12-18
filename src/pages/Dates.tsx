import { useMemo, useState } from 'react'
import { addDays, clock, longDate, monthYear, shortDate } from '../domain/dates'
import { masaName, upcomingDates } from '../domain/observances'
import { dayInfo, nishita, spanText } from '../domain/panchang'
import { TITHIS, isDue, isMissed } from '../domain/schedule'
import type { ISODate } from '../domain/types'
import { useEntry } from '../entry/EntryHost'
import { useDiary } from '../store/DiaryProvider'
import { CARD } from '../ui/classes'
import { MonthCalendar, MonthNav } from '../ui/MonthCalendar'
import { useToday } from '../ui/useToday'

const ROW_ACTION =
  'px-sm py-0.5 rounded bg-surface-container-low border border-outline-variant font-body text-body-sm text-on-surface-variant hover:text-on-surface'

export default function Dates() {
  const { diary, update } = useDiary()
  const entry = useEntry()
  const date = useToday()
  const [month, setMonth] = useState(date.slice(0, 7))
  const [selected, setSelected] = useState<ISODate | null>(null)
  const sel = selected ?? date
  const loc = diary.profile.location

  const p = dayInfo(sel, loc)
  const masa = masaName(p.masa, p.tithi, diary.profile.system)
  const night = nishita(sel, addDays(sel, 1), loc)
  const windows: [string, string, string][] = [
    ['Brahma Muhurta', 'Early morning · Pre-dawn dhyana', spanText(p.brahma, clock)],
    ['Pratah Sandhya (Sunrise)', 'Morning Gayatri & nitya japa', `Sunrise ${clock(p.sunrise)}`],
    ['Abhijit Muhurta', 'Midday auspicious window', spanText(p.abhijit, clock)],
    ['Sayam Sandhya (Sunset)', 'Evening sandhya & stotra', `Sunset ${clock(p.sunset)}`],
    ['Nishita Muhurta', 'Night · Quiet mantra upasana', spanText(night, clock)],
  ]

  const upcoming = useMemo(() => upcomingDates(diary, date), [diary, date])

  const statusOf = (d: ISODate) => {
    if (isMissed(diary, d, date)) return { name: 'missed', dot: 'bg-tertiary' }
    const mine = diary.sadhanas.filter((s) => isDue(s, d, loc))
    if (mine.some((s) => s.kind === 'sankalpa')) return { dot: 'bg-primary' }
    return mine.some((s) => ['festival', 'collective', 'tithi'].includes(s.kind)) ? { dot: 'bg-secondary' } : {}
  }

  return (
    <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-xl py-xl flex flex-col gap-xl">
      <section className="flex flex-wrap items-end justify-between gap-md pb-lg border-b border-outline-variant">
        <div>
          <h1 className="font-headline text-display-lg text-on-surface text-balance">Dates &amp; Muhurtas</h1>
          <p className="font-body text-body-md text-on-surface-variant mt-xs">
            Panchangam timings, special tithis, sankalpa milestones, and daily muhurta windows.
          </p>
        </div>
        <span className="font-mono text-mono-md text-on-surface-variant">
          {monthYear(sel)} · {masa}
        </span>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-xl items-start">
        <section className="lg:col-span-7 flex flex-col gap-lg scroll-panel">
          <article className={CARD}>
            <div className="flex items-center justify-between gap-sm pb-sm border-b border-outline-variant">
              <div className="flex flex-wrap items-center gap-x-md gap-y-xs">
                {[
                  ['bg-primary', 'Sankalpa'],
                  ['bg-secondary', 'Special tithi'],
                  ['bg-tertiary', 'Missed'],
                ].map(([c, l]) => (
                  <span key={l} className="inline-flex items-center gap-xs">
                    <span className={`w-2 h-2 rounded-full ${c}`} aria-hidden="true" />
                    <span className="font-body text-body-sm text-on-surface-variant">{l}</span>
                  </span>
                ))}
              </div>
              <MonthNav month={month} onChange={setMonth} />
            </div>
            <MonthCalendar month={month} selected={sel} today={date} statusOf={statusOf} onSelect={setSelected} cellClass="h-11" />
          </article>

          <article className={CARD}>
            <div className="flex items-baseline justify-between gap-sm pb-sm border-b border-outline-variant">
              <h2 className="font-title text-title-md text-on-surface">Daily muhurta timings</h2>
              <span className="font-body text-body-sm text-on-surface-variant">
                {longDate(sel)} · {TITHIS[p.tithi]}
              </span>
            </div>
            <div className="divide-y divide-outline-variant">
              {windows.map(([title, sub, value]) => (
                <div key={title} className="py-sm first:pt-0 last:pb-0 flex items-center justify-between gap-md">
                  <div>
                    <span className="font-body text-body-md text-on-surface block">{title}</span>
                    <span className="font-body text-body-sm text-on-surface-variant block">{sub}</span>
                  </div>
                  <span className="font-mono text-mono-md text-secondary tabular-nums text-right">{value}</span>
                </div>
              ))}
            </div>
          </article>
        </section>

        <section className="lg:col-span-5 flex flex-col gap-lg scroll-panel">
          <article className={CARD}>
            <div className="flex items-baseline justify-between gap-sm pb-sm border-b border-outline-variant">
              <h2 className="font-title text-title-md text-on-surface">Upcoming special dates</h2>
              <button
                type="button"
                className="font-label text-label-lg text-primary hover:underline"
                onClick={() => entry.open({ step: 'form', kind: 'sankalpa', category: 'festival' })}
              >
                + Add festival sankalpa
              </button>
            </div>
            <div className="divide-y divide-outline-variant">
              {upcoming.map((it, i) => {
                const s = it.sadhana
                const skippable = s && (s.kind === 'festival' || s.kind === 'collective')
                return (
                  <div
                    key={i}
                    className={`py-md first:pt-0 last:pb-0 flex items-start justify-between gap-sm ${skippable && s.quiet ? 'opacity-60' : ''}`}
                  >
                    <div>
                      <span className="font-body text-body-md text-on-surface block">{it.title}</span>
                      <span className="font-body text-body-sm text-on-surface-variant block">
                        {shortDate(it.date)} · {it.sub}
                      </span>
                    </div>
                    <div className="flex items-center gap-sm shrink-0">
                      <span
                        className={`font-body text-body-sm ${it.type === 'Special tithi' || it.type === 'Festival / season' ? 'text-secondary' : 'text-primary'}`}
                      >
                        {it.type}
                      </span>
                      {skippable && (
                        <button
                          type="button"
                          className={ROW_ACTION}
                          aria-pressed={!!s.quiet}
                          onClick={() =>
                            update((d) => {
                              const x = d.sadhanas.find((y) => y.id === s.id)
                              if (x) x.quiet = !x.quiet
                            })
                          }
                        >
                          {s.quiet ? 'Skipped' : 'Skip'}
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
              {!upcoming.length && <p className="font-body text-body-sm text-on-surface-variant">Nothing in the next 30 days.</p>}
            </div>
          </article>
        </section>
      </div>
    </main>
  )
}
