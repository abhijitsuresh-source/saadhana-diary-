import { useState } from 'react'
import { between, dayMonthYear, shortDate } from '../domain/dates'
import { formatCount, num } from '../domain/format'
import { KIND_LONG, SITTING_LONG, TITHIS, doneOn, dueDays, frequencyText, isFinished, totalDone } from '../domain/schedule'
import { hhmm12 } from '../domain/dates'
import type { Diary, Sadhana } from '../domain/types'
import { useEntry } from '../entry/EntryHost'
import { useDiary } from '../store/DiaryProvider'
import { CARD } from '../ui/classes'
import { useDialogs } from '../ui/Dialogs'
import { useToday } from '../ui/useToday'

type State = 'ongoing' | 'upcoming' | 'completed'
type Filter = 'all' | State
const ACTION =
  'px-sm py-0.5 rounded bg-surface-container-low border border-outline-variant font-body text-body-sm text-on-surface-variant hover:text-on-surface shrink-0'

function Card({ s, state, diary, date }: { s: Sadhana; state: State; diary: Diary; date: string }) {
  const { update } = useDiary()
  const entry = useEntry()
  const { ask, confirm } = useDialogs()
  const p = s.practices[0]
  const sum = totalDone(s, diary)
  const days = dueDays(s, diary.profile.location, date)
  const kept = days.filter((d) => doneOn(diary, s, d)).length

  let pct: number | null = null
  let right: string
  if (s.totalTarget) {
    pct = sum / s.totalTarget
    right = `${Math.floor(Math.min(1, pct) * 100)}% done`
  } else if (s.endDate && !s.tithis?.length) {
    const len = between(s.startDate, s.endDate) + 1
    const at = Math.max(0, Math.min(len, between(s.startDate, date) + 1))
    pct = at / len
    right = `Day ${at} / ${len}`
  } else right = (KIND_LONG[s.kind] ?? '').split(' ')[0]!
  if (state === 'upcoming') {
    right = `In ${between(date, s.startDate)} days`
    pct = null
  }

  const meta = p
    ? [
        SITTING_LONG[p.sitting],
        hhmm12(p.time),
        `Target ${formatCount(p.target, p.unit, diary.profile)} · ${p.name}`,
        s.purpose,
        s.group && `With ${s.group}`,
        frequencyText(s.frequency),
        s.tithis?.length ? s.tithis.map((i) => TITHIS[i]).join(', ') : '',
      ]
        .filter(Boolean)
        .join(' · ')
    : ''
  let info =
    state === 'upcoming'
      ? `Starts ${shortDate(s.startDate)}`
      : s.totalTarget
        ? `${num(sum)} / ${num(s.totalTarget)} japa · ${num(Math.max(0, s.totalTarget - sum))} remaining`
        : `${kept} of ${days.length} days completed · ${num(sum)} japa${s.endDate ? ' · Ends ' + dayMonthYear(s.endDate) : ''}`
  if (s.closing) info += ` · ${s.closing}`

  const complete = async () => {
    const note = await ask({
      title: 'Mark this complete',
      message: 'Add a closing note if you like (purnahuti, reflection).',
      label: 'Closing note (optional)',
      confirmLabel: 'Complete',
    })
    if (note === null) return
    update((d) => {
      const x = d.sadhanas.find((y) => y.id === s.id)
      if (!x) return
      x.completedOn = date
      delete x.autoDone
      if (note.trim()) x.closing = note.trim()
      else delete x.closing
    })
  }
  const remove = async () => {
    if (
      !(await confirm({
        title: `Remove “${s.name}”?`,
        message: 'Its progress will be removed too. This cannot be undone.',
        confirmLabel: 'Remove',
      }))
    )
      return
    update((d) => {
      for (const pr of s.practices) for (const day of Object.values(d.logs)) delete day[pr.id]
      d.sadhanas = d.sadhanas.filter((x) => x.id !== s.id)
    })
  }

  return (
    <article className={CARD}>
      <div className="flex items-start justify-between gap-md">
        <div>
          <span className="inline-block px-sm py-xs rounded bg-primary-soft text-on-primary-soft font-label text-label-sm mb-xs">
            {state === 'completed' ? `Completed · ${KIND_LONG[s.kind]}` : KIND_LONG[s.kind]}
          </span>
          <h3 className="font-title text-title-md text-on-surface">{s.name}</h3>
          <p className="font-body text-body-sm text-on-surface-variant mt-xs">{meta}</p>
        </div>
        <span className="font-mono text-mono-md text-primary tabular-nums shrink-0">{right}</span>
      </div>
      {pct !== null && (
        <div
          role="progressbar"
          aria-valuenow={Math.min(100, Math.round(pct * 100))}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${s.name} progress`}
          className="w-full h-2 rounded-full bg-surface-container overflow-hidden"
        >
          <div className="h-full bg-primary rounded-full" style={{ width: `${Math.min(100, Math.round(pct * 100))}%` }} />
        </div>
      )}
      <div className="flex items-center justify-between gap-sm pt-sm border-t border-outline-variant">
        <span className="font-body text-body-sm text-on-surface-variant tabular-nums">{info}</span>
        <span className="flex flex-wrap gap-xs justify-end">
          <button type="button" className={ACTION} onClick={() => entry.open({ step: 'form', kind: 'sankalpa', editId: s.id })}>
            Edit
          </button>
          {state === 'ongoing' && (
            <button type="button" className={ACTION} onClick={() => void complete()}>
              Complete
            </button>
          )}
          {state !== 'completed' && (s.kind === 'festival' || s.kind === 'collective') && (
            <button
              type="button"
              className={ACTION}
              aria-pressed={!!s.quiet}
              onClick={() =>
                update((d) => {
                  const x = d.sadhanas.find((y) => y.id === s.id)
                  if (x) x.quiet = !x.quiet
                })
              }
            >
              {s.quiet ? 'Skipped quietly' : 'Skip quietly'}
            </button>
          )}
          <button type="button" className={ACTION} onClick={() => void remove()}>
            Remove
          </button>
        </span>
      </div>
    </article>
  )
}

export default function Sankalpas() {
  const { diary } = useDiary()
  const entry = useEntry()
  const date = useToday()
  const [filter, setFilter] = useState<Filter>('all')

  const groups: Record<State, Sadhana[]> = {
    ongoing: diary.sadhanas.filter((s) => !isFinished(s, date) && s.startDate <= date),
    upcoming: diary.sadhanas.filter((s) => !isFinished(s, date) && s.startDate > date),
    completed: diary.sadhanas.filter((s) => isFinished(s, date)),
  }
  const tabs: [Filter, string, number][] = [
    ['all', 'All', diary.sadhanas.length],
    ['ongoing', 'Ongoing', groups.ongoing.length],
    ['upcoming', 'Upcoming', groups.upcoming.length],
    ['completed', 'Completed', groups.completed.length],
  ]
  const show = (k: State) => filter === 'all' || filter === k
  const empty = (k: State) => <p className="font-body text-body-md text-on-surface-variant">No {k} sankalpas yet.</p>

  return (
    <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-xl py-xl flex flex-col gap-xl">
      <section className="flex flex-wrap items-end justify-between gap-md pb-lg border-b border-outline-variant">
        <div>
          <h1 className="font-headline text-display-lg text-on-surface text-balance">Sankalpas &amp; Saadhanas</h1>
          <p className="font-body text-body-md text-on-surface-variant mt-xs">
            Active vows, ongoing nitya practices, upcoming commitments, and completed sankalpas.
          </p>
        </div>
        <div
          role="tablist"
          aria-label="Filter sadhanas"
          className="inline-flex items-center gap-xs p-xs rounded bg-surface-container-low border border-outline-variant"
        >
          {tabs.map(([k, label, n]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={filter === k}
              onClick={() => setFilter(k)}
              className={`px-md py-xs rounded ${filter === k ? 'bg-surface-container-lowest text-on-surface border border-outline-variant' : 'text-on-surface-variant hover:text-on-surface border border-transparent'}`}
            >
              <span className="font-label text-label-lg">
                {label} ({n})
              </span>
            </button>
          ))}
        </div>
      </section>

      <div className={`grid grid-cols-1 gap-xl items-start ${filter === 'all' ? 'lg:grid-cols-3' : ''}`}>
        {show('ongoing') && (
          <section className="flex flex-col gap-md scroll-panel">
            <div className="flex flex-wrap items-baseline justify-between gap-sm sticky top-0 z-[1] bg-surface/90 backdrop-blur-sm py-xs">
              <h2 className="font-headline text-headline-md text-on-surface">Ongoing</h2>
              <button
                type="button"
                className="font-label text-label-lg text-primary hover:underline"
                onClick={() => entry.open({ step: 'form', kind: 'sankalpa', category: 'festival' })}
              >
                + Add festival / collective
              </button>
            </div>
            <span className="font-body text-body-sm text-on-surface-variant">
              {groups.ongoing.length} active commitment{groups.ongoing.length === 1 ? '' : 's'}
            </span>
            {groups.ongoing.length ? (
              <div className={`grid grid-cols-1 gap-lg ${filter === 'all' ? '' : 'md:grid-cols-2'}`}>
                {groups.ongoing.map((s) => (
                  <Card key={s.id} s={s} state="ongoing" diary={diary} date={date} />
                ))}
              </div>
            ) : (
              empty('ongoing')
            )}
          </section>
        )}
        {show('upcoming') && (
          <section className="flex flex-col gap-md scroll-panel">
            <h2 className="font-headline text-headline-md text-on-surface sticky top-0 z-[1] bg-surface/90 backdrop-blur-sm py-xs">Upcoming</h2>
            {groups.upcoming.length
              ? groups.upcoming.map((s) => <Card key={s.id} s={s} state="upcoming" diary={diary} date={date} />)
              : empty('upcoming')}
          </section>
        )}
        {show('completed') && (
          <section className="flex flex-col gap-md scroll-panel">
            <h2 className="font-headline text-headline-md text-on-surface sticky top-0 z-[1] bg-surface/90 backdrop-blur-sm py-xs">Completed</h2>
            {groups.completed.length
              ? groups.completed.map((s) => <Card key={s.id} s={s} state="completed" diary={diary} date={date} />)
              : empty('completed')}
          </section>
        )}
      </div>
    </main>
  )
}
