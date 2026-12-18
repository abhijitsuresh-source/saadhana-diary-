import { useMemo, useState } from 'react'
import { hhmm12, longDate } from '../domain/dates'
import { analyse } from '../domain/analysis'
import { num } from '../domain/format'
import { SITTING_LONG, doneOn, isDue } from '../domain/schedule'
import type { ISODate } from '../domain/types'
import { useDiary } from '../store/DiaryProvider'
import { CARD } from '../ui/classes'
import { useDialogs } from '../ui/Dialogs'
import { useEntry } from '../entry/EntryHost'
import { AdjustDialog } from './today/dialogs'
import type { Practice, Sadhana } from '../domain/types'
import { MonthCalendar, MonthNav } from '../ui/MonthCalendar'
import { useToday } from '../ui/useToday'

type DayState = 'completed' | 'missed' | 'today' | 'upcoming' | ''
type Filter = 'all' | 'completed' | 'missed'
const DOT: Record<string, string> = { completed: 'bg-primary', missed: 'bg-tertiary', upcoming: 'bg-outline', today: 'bg-primary' }
const BADGE: Record<string, string> = { completed: 'Completed', missed: 'Missed', today: 'Today', upcoming: 'Upcoming' }

const MINI = 'px-sm py-0.5 rounded border border-outline-variant font-body text-body-sm text-on-surface-variant hover:bg-surface-container-low'

function Row({ name, sub, value, actions }: { name: string; sub: string; value: string; actions?: React.ReactNode }) {
  return (
    <div className="py-sm first:pt-0 last:pb-0 flex items-center justify-between gap-md">
      <div>
        <span className="font-body text-body-md text-on-surface block">{name}</span>
        <span className="font-body text-body-sm text-on-surface-variant block">{sub}</span>
      </div>
      <div className="flex items-center gap-sm shrink-0">
        <span className="font-mono text-mono-md text-on-surface tabular-nums text-right">{value}</span>
        {actions}
      </div>
    </div>
  )
}

export default function History() {
  const { diary, update } = useDiary()
  const date = useToday()
  const [month, setMonth] = useState(date.slice(0, 7))
  const [selected, setSelected] = useState<ISODate | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const entry = useEntry()
  const { confirm } = useDialogs()
  const [adjusting, setAdjusting] = useState<{ s: Sadhana; p: Practice } | null>(null)
  const sel = selected ?? date
  const loc = diary.profile.location

  const stateOf = (d: ISODate): DayState => {
    const mine = diary.sadhanas.filter((s) => isDue(s, d, loc))
    const extra = diary.entries.some((e) => e.date === d)
    if (d > date) return mine.length ? 'upcoming' : ''
    if (!mine.length) return extra ? 'completed' : ''
    if (mine.every((s) => doneOn(diary, s, d))) return 'completed'
    if (d === date) return 'today'
    return mine.some((s) => !s.quiet && !doneOn(diary, s, d)) ? 'missed' : ''
  }

  const due = diary.sadhanas.filter((s) => isDue(s, sel, loc)).flatMap((s) => s.practices.map((p) => ({ s, p })))
  const notes = diary.entries.filter((e) => e.date === sel)
  const done = due.filter((x) => diary.logs[sel]?.[x.p.id]?.status === 'done').length
  const state = stateOf(sel)
  const analysis = useMemo(() => analyse(diary, date), [diary, date])

  const markDone = (id: string, target: number) =>
    update((d) => {
      ;(d.logs[sel] ??= {})[id] = { status: 'done', count: target, time: '' }
    })

  const tabs: [Filter, string][] = [
    ['all', 'All days'],
    ['completed', 'Completed'],
    ['missed', 'Missed'],
  ]
  const stats: [string, number, string, string][] = [
    ['Total sadhanas done', analysis.withProgress, `${analysis.loggedSittings} practices logged`, 'text-on-surface'],
    ['Festival sadhanas', analysis.seasonal, 'Seasonal & tithi', 'text-secondary'],
    ['Completed entirely', analysis.fulfilled, 'Fulfilled in full', 'text-primary'],
    ['Incomplete', analysis.endedEarly, 'Ended before target', 'text-on-surface'],
    ['Skipped', analysis.skipped, 'Marked skipped', 'text-tertiary'],
  ]
  return (
    <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-xl py-xl flex flex-col gap-xl">
      <section className="flex flex-wrap items-end justify-between gap-md pb-lg border-b border-outline-variant">
        <div>
          <h1 className="font-headline text-display-lg text-on-surface text-balance">Saadhana History</h1>
          <p className="font-body text-body-md text-on-surface mt-xs">
            Select any date on the calendar to review your logged sittings, times, counts, and missed days.
          </p>
        </div>
        <div
          role="tablist"
          aria-label="Highlight days on calendar"
          className="inline-flex items-center gap-xs p-xs rounded bg-surface-container-low border border-outline-variant"
        >
          {tabs.map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={filter === k}
              onClick={() => setFilter(k)}
              className={`px-md py-xs rounded ${filter === k ? 'bg-surface-container-lowest text-on-surface border border-outline-variant' : 'text-on-surface-variant hover:text-on-surface border border-transparent'}`}
            >
              <span className="font-label text-label-lg">{label}</span>
            </button>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-xl items-start">
        <section className="lg:col-span-7 flex flex-col gap-lg">
          <article className={CARD}>
            <div className="flex items-center justify-between gap-sm pb-sm border-b border-outline-variant">
              <div className="flex flex-wrap items-center gap-x-md gap-y-xs">
                {[
                  ['bg-primary', 'Completed'],
                  ['bg-tertiary', 'Missed / Partial'],
                  ['bg-outline', 'Upcoming'],
                ].map(([c, l]) => (
                  <span key={l} className="inline-flex items-center gap-xs">
                    <span className={`w-2 h-2 rounded-full ${c}`} aria-hidden="true" />
                    <span className="font-body text-body-sm text-on-surface-variant">{l}</span>
                  </span>
                ))}
              </div>
              <MonthNav month={month} onChange={setMonth} />
            </div>
            <MonthCalendar
              month={month}
              selected={sel}
              today={date}
              cellClass="h-12"
              onSelect={setSelected}
              statusOf={(d) => {
                const st = stateOf(d)
                return { name: st || undefined, dim: filter !== 'all' && st !== filter, dot: DOT[st] }
              }}
            />
          </article>
        </section>

        <section className="lg:col-span-5 flex flex-col gap-lg scroll-panel">
          <article className={CARD}>
            <header className="flex items-start justify-between gap-md pb-sm border-b border-outline-variant">
              <div>
                <h2 className="font-title text-title-md text-on-surface">{longDate(sel)}</h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {sel > date ? `${due.length} practices planned` : `${done} of ${due.length} practices completed`}
                </p>
              </div>
              {state && (
                <span
                  className={`px-sm py-xs rounded font-label text-label-sm shrink-0 ${state === 'missed' ? 'bg-tertiary-container text-on-tertiary-container' : 'bg-primary-soft text-on-primary-soft'}`}
                >
                  {BADGE[state]}
                </span>
              )}
            </header>
            <div className="divide-y divide-outline-variant">
              {due.map(({ s, p }) => {
                const l = diary.logs[sel]?.[p.id]
                const sub = `${SITTING_LONG[p.sitting]} · ${l ? (l.status === 'done' ? (l.time ? 'Logged ' + hhmm12(l.time) : 'Logged') : 'Skipped') : 'Not logged'}`
                const canFill = sel <= date && l?.status !== 'done'
                return (
                  <div key={p.id} className="py-sm first:pt-0 last:pb-0 flex items-center justify-between gap-md">
                    <div>
                      <span className="font-body text-body-md text-on-surface block">{p.name}</span>
                      <span className="font-body text-body-sm text-on-surface-variant block">{sub}</span>
                    </div>
                    <div className="flex items-center gap-sm shrink-0">
                      {canFill ? (
                        <button type="button" onClick={() => markDone(p.id, p.target)} className={MINI}>
                          Mark done
                        </button>
                      ) : (
                        <span className="font-mono text-mono-md text-on-surface tabular-nums">
                          {l?.status === 'done' ? String(l.count) : ''}
                        </span>
                      )}
                      {sel <= date && (
                        <button type="button" onClick={() => setAdjusting({ s, p })} className={MINI} aria-label={`Edit ${p.name}`}>
                          Edit
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
              {notes.map((e) => (
                <Row
                  key={e.id}
                  name={e.mantra || 'Note'}
                  sub={e.note || 'Random japa entry'}
                  value={e.count ? String(e.count) : ''}
                  actions={
                    <>
                      <button type="button" className={MINI} onClick={() => entry.open({ step: 'japa', editId: e.id })}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className={MINI}
                        onClick={() =>
                          void confirm({ title: 'Delete this entry?', message: 'This cannot be undone.', confirmLabel: 'Delete' }).then(
                            (yes) => yes && update((d) => void (d.entries = d.entries.filter((x) => x.id !== e.id))),
                          )
                        }
                      >
                        Delete
                      </button>
                    </>
                  }
                />
              ))}
              {!due.length && !notes.length && (
                <p className="font-body text-body-sm text-on-surface-variant py-sm">Nothing recorded for this date.</p>
              )}
            </div>
          </article>
        </section>
      </div>

      <section aria-labelledby="practice-analysis-heading" className="flex flex-col gap-lg pt-md border-t border-outline-variant">
        <h2 id="practice-analysis-heading" className="font-headline text-headline-md text-on-surface">
          Saadhana Analysis
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-md">
          {stats.map(([title, n, sub, tone]) => (
            <article
              key={title}
              className="bg-surface-container-lowest/85 border border-outline-variant rounded-md p-md flex flex-col gap-xs"
            >
              <span className="font-body text-body-sm text-on-surface-variant">{title}</span>
              <span className={`font-headline text-headline-lg tabular-nums ${tone}`}>{n}</span>
              <span className="font-body text-body-sm text-on-surface-variant">{sub}</span>
            </article>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-xl items-start">
          <article className={CARD}>
            <div className="flex items-baseline justify-between gap-sm pb-sm border-b border-outline-variant">
              <h3 className="font-title text-title-md text-on-surface">Total japa count by mantra</h3>
              <span className="font-mono text-mono-md text-primary tabular-nums">{num(analysis.japaTotal)} total</span>
            </div>
            <div className="divide-y divide-outline-variant max-h-[240px] overflow-y-auto pr-xs">
              {analysis.japaByMantra.map((m) => (
                <Row
                  key={m.name}
                  name={m.name}
                  sub="Japa and recitations"
                  value={num(m.count) + (m.malas !== null ? ` (${m.malas} malas)` : '')}
                />
              ))}
              {!analysis.japaByMantra.length && <p className="font-body text-body-sm text-on-surface-variant py-sm">Nothing logged yet.</p>}
            </div>
          </article>
          <article className={CARD}>
            <div className="flex items-baseline justify-between gap-sm pb-sm border-b border-outline-variant">
              <h3 className="font-title text-title-md text-on-surface">Sadhanas by deity</h3>
              <span className="font-mono text-mono-md text-primary tabular-nums">{diary.sadhanas.length} saadhanas</span>
            </div>
            <div className="divide-y divide-outline-variant max-h-[240px] overflow-y-auto pr-xs">
              {analysis.byDeity.map((g) => (
                <Row
                  key={g.name}
                  name={g.name}
                  sub={g.sadhanas.join(', ')}
                  value={`${g.sadhanas.length} saadhana${g.sadhanas.length === 1 ? '' : 's'}`}
                />
              ))}
              {!analysis.byDeity.length && <p className="font-body text-body-sm text-on-surface-variant py-sm">Nothing logged yet.</p>}
            </div>
          </article>
        </div>
      </section>
      {adjusting && (
        <AdjustDialog
          key={adjusting.p.id + sel}
          practice={adjusting.p}
          profile={diary.profile}
          when={sel === date ? 'today' : 'on this day'}
          current={diary.logs[sel]?.[adjusting.p.id] ? { count: diary.logs[sel]![adjusting.p.id]!.count, time: diary.logs[sel]![adjusting.p.id]!.time } : null}
          onClear={
            diary.logs[sel]?.[adjusting.p.id]
              ? () => {
                  const id = adjusting.p.id
                  update((d) => void delete d.logs[sel]?.[id])
                  setAdjusting(null)
                }
              : undefined
          }
          onClose={() => setAdjusting(null)}
          onSave={({ unit, log }) => {
            const { s, p } = adjusting
            update((d) => {
              const dp = d.sadhanas.find((x) => x.id === s.id)?.practices.find((x) => x.id === p.id)
              if (dp) dp.unit = unit
              ;(d.logs[sel] ??= {})[p.id] = log as never
            })
            setAdjusting(null)
          }}
        />
      )}
    </main>
  )
}
