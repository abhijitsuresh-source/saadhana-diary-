import { useMemo, useState } from 'react'
import { addDays, clock, longDate, monthYear, nowHHMM, hhmm12 } from '../domain/dates'
import { dayInfo, nishita, spanText } from '../domain/panchang'
import { SITTING_KEYS, SITTING_NAME, SITTING_TITLE, isDue, isMissedOnToday } from '../domain/schedule'
import type { SittingKey } from '../domain/schedule'
import { tithiText } from '../domain/summary'
import type { DayLog, Diary, ISODate, Practice, Sadhana } from '../domain/types'
import { useDiary } from '../store/DiaryProvider'
import { BTN_SMALL, CARD } from '../ui/classes'
import { Icon } from '../ui/Icon'
import { MonthCalendar } from '../ui/MonthCalendar'
import { useToday } from '../ui/useToday'
import { AdjustDialog, TimeDialog } from './today/dialogs'
import { DayDetail } from './today/DayDetail'
import { PracticeRow } from './today/PracticeRow'

interface Item {
  s: Sadhana
  p: Practice
}
type TimeTarget = { title: string; value: string; apply: (draft: Diary, time: string) => void }

export default function Today() {
  const { diary, update } = useDiary()
  const date = useToday()
  const [selected, setSelected] = useState<ISODate | null>(null)
  const [timeDialog, setTimeDialog] = useState<TimeTarget | null>(null)
  const [adjusting, setAdjusting] = useState<Item | null>(null)
  const sel = selected ?? date
  const loc = diary.profile.location

  const items: Item[] = useMemo(
    () => diary.sadhanas.filter((s) => isDue(s, date, loc)).flatMap((s) => s.practices.map((p) => ({ s, p }))),
    [diary.sadhanas, date, loc],
  )
  const logOf = (id: string): DayLog | undefined => diary.logs[date]?.[id]
  const done = items.filter((i) => logOf(i.p.id)?.status === 'done').length

  const day = dayInfo(date, loc)
  const when: Record<SittingKey, string> = {
    'early-morning': spanText(day.brahma, clock),
    morning: `Sunrise ${clock(day.sunrise)}`,
    abhijit: spanText(day.abhijit, clock),
    evening: `Sunset ${clock(day.sunset)}`,
    night: spanText(nishita(date, addDays(date, 1), loc), clock) ? `Nishita ${spanText(nishita(date, addDays(date, 1), loc), clock)}` : '',
  }

  const setLog = (d: Diary, id: string, value: DayLog | null) => {
    const logs = (d.logs[date] ??= {})
    if (value) logs[id] = value
    else delete logs[id]
  }

  const month = date.slice(0, 7)
  const statusOf = (d: ISODate) => {
    const missed = isMissedOnToday(diary, d, date)
    const sankalpa = diary.sadhanas.some((s) => s.kind === 'sankalpa' && isDue(s, d, loc))
    const special = diary.sadhanas.some((s) => ['festival', 'collective', 'tithi'].includes(s.kind) && isDue(s, d, loc))
    return {
      name: missed ? 'missed' : undefined,
      dot: missed ? 'bg-tertiary' : sankalpa ? 'bg-primary' : special ? 'bg-secondary' : undefined,
    }
  }

  return (
    <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-xl py-xl flex flex-col gap-xl">
      <section className="flex flex-wrap items-end justify-between gap-md pb-lg border-b border-outline-variant">
        <div>
          <h1 className="font-headline text-display-lg text-on-surface text-balance">{longDate(date)}</h1>
          <p className="font-body text-body-md text-on-surface-variant mt-xs">
            Tithi: {tithiText(date, loc)} · Sunrise {clock(day.sunrise)} – Sunset {clock(day.sunset)}
          </p>
        </div>
        <span className="font-body text-body-md text-on-surface-variant tabular-nums">
          {done} of {items.length} practices done
        </span>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-xl items-start">
        <section aria-labelledby="today-progress-heading" className="lg:col-span-7 flex flex-col gap-lg scroll-panel">
          <h2 id="today-progress-heading" className="font-headline text-headline-md text-on-surface">
            Today’s Saadhana
          </h2>

          {SITTING_KEYS.map((key) => {
            const mine = items.filter((i) => i.p.sitting === key)
            if (!mine.length) return null
            const allDone = mine.every((i) => logOf(i.p.id)?.status === 'done')
            const stamp = diary.times[date]?.[key] ?? ''
            return (
              <article key={key} className={CARD}>
                <header className="flex items-center justify-between gap-md pb-md border-b border-outline-variant">
                  <div>
                    <div className="flex flex-wrap items-baseline gap-x-sm gap-y-0.5">
                      <h3 className="font-title text-title-md text-on-surface">{SITTING_TITLE[key]}</h3>
                      <span className="font-mono text-mono-md text-secondary tabular-nums">{when[key]}</span>
                    </div>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      {SITTING_NAME[key]} · {mine.length} {mine.length === 1 ? 'practice' : 'practices'}
                    </p>
                  </div>
                  <div className="flex items-center gap-sm shrink-0">
                    <button
                      type="button"
                      className={BTN_SMALL}
                      onClick={() =>
                        setTimeDialog({
                          title: `${SITTING_TITLE[key]} sitting time`,
                          value: stamp,
                          apply: (d: Diary, t: string) => {
                            ;(d.times[date] ??= {})[key] = t
                          },
                        })
                      }
                    >
                      <Icon name="schedule" size={16} />
                      <span className="font-body text-body-sm tabular-nums">{stamp ? hhmm12(stamp) : 'Add time'}</span>
                    </button>
                    <button
                      type="button"
                      className={`shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-xs px-md py-xs rounded-full border border-outline-variant transition-colors ${allDone ? 'bg-primary text-on-primary' : 'bg-primary-soft text-on-primary-soft hover:bg-surface-container'}`}
                      onClick={() =>
                        update((d) => {
                          for (const i of mine) {
                            const cur = d.logs[date]?.[i.p.id]
                            if (allDone) setLog(d, i.p.id, null)
                            else if (cur?.status !== 'done' && cur?.status !== 'skipped')
                              setLog(d, i.p.id, { status: 'done', count: i.p.target, time: stamp || nowHHMM() })
                          }
                        })
                      }
                    >
                      <Icon name="done_all" size={16} />
                      <span className="font-label text-label-lg">{allDone ? 'Sitting done' : 'Complete sitting'}</span>
                    </button>
                  </div>
                </header>
                <div className="flex flex-col divide-y divide-outline-variant">
                  {mine.map(({ s, p }) => (
                    <PracticeRow
                      key={p.id}
                      sadhana={s}
                      practice={p}
                      log={logOf(p.id)}
                      profile={diary.profile}
                      onToggle={(on) => update((d) => setLog(d, p.id, on ? { status: 'done', count: p.target, time: nowHHMM() } : null))}
                      onTime={() =>
                        setTimeDialog({
                          title: `${p.name} time`,
                          value: logOf(p.id)?.time || p.time,
                          apply: (d: Diary, t: string) => {
                            const cur = d.logs[date]?.[p.id]
                            if (cur) cur.time = t
                            else {
                              const ds = d.sadhanas.find((x) => x.id === s.id)?.practices.find((x) => x.id === p.id)
                              if (ds) ds.time = t
                            }
                          },
                        })
                      }
                      onAdjust={() => setAdjusting({ s, p })}
                    />
                  ))}
                </div>
              </article>
            )
          })}
          {!items.length && (
            <p className="font-body text-body-md text-on-surface-variant">
              Nothing for today yet. Use New entry to add a sadhana or sankalpa.
            </p>
          )}
        </section>

        <section aria-labelledby="calendar-heading" className="lg:col-span-5 flex flex-col gap-lg scroll-panel">
          <div className="flex items-baseline justify-between gap-sm">
            <h2 id="calendar-heading" className="font-headline text-headline-md text-on-surface">
              Sankalpa calendar
            </h2>
            <span className="font-body text-body-sm text-on-surface-variant">{monthYear(month + '-01')}</span>
          </div>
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
              <span className="font-body text-body-sm text-on-surface-variant shrink-0">Select a date</span>
            </div>
            <MonthCalendar month={month} selected={sel} today={date} statusOf={statusOf} onSelect={setSelected} />
            <DayDetail diary={diary} selected={sel} today={date} />
          </article>
        </section>
      </div>

      {timeDialog && (
        <TimeDialog
          title={timeDialog.title}
          value={timeDialog.value}
          onClose={() => setTimeDialog(null)}
          onSave={(t) => {
            update((d) => timeDialog.apply(d, t))
            setTimeDialog(null)
          }}
        />
      )}
      {adjusting && (
        <AdjustDialog
          key={adjusting.p.id}
          practice={adjusting.p}
          profile={diary.profile}
          current={logOf(adjusting.p.id) ? { count: logOf(adjusting.p.id)!.count, time: logOf(adjusting.p.id)!.time } : null}
          onClose={() => setAdjusting(null)}
          onSave={({ unit, log }) => {
            const { s, p } = adjusting
            update((d) => {
              const dp = d.sadhanas.find((x) => x.id === s.id)?.practices.find((x) => x.id === p.id)
              if (dp) dp.unit = unit
              setLog(d, p.id, log as DayLog)
            })
            setAdjusting(null)
          }}
        />
      )}
    </main>
  )
}
