import { useMemo, useState } from 'react'
import { addDays, clock, newId, shortDate, today } from '../domain/dates'
import { malaSizeOf } from '../domain/format'
import { dayInfo } from '../domain/panchang'
import { SITTING_KEYS, TITHIS, USUAL_TIME, WEEKDAY_SHORT, nthOccurrence } from '../domain/schedule'
import type { SittingKey } from '../domain/schedule'
import { spanText } from '../domain/panchang'
import type { Frequency, Sadhana } from '../domain/types'
import { useDiary } from '../store/DiaryProvider'
import { BTN_PRIMARY, BTN_SECONDARY, HINT, INPUT, INPUT_MONO, LABEL } from '../ui/classes'
import { CountField, useCountField } from '../ui/CountField'
import { Segmented } from '../ui/Segmented'
import { buildSadhana, categoryOf, cleanFrequency } from './build'
import type { Category, EntryKind } from './build'
import { appendText, useDictation } from './useDictation'

const KINDS: { value: EntryKind; title: string; hint: string }[] = [
  { value: 'sadhana', title: 'New sadhana', hint: 'Ongoing daily practice' },
  { value: 'sankalpa', title: 'New sankalpa', hint: 'Fixed days or total japa' },
]
const CATEGORIES: { value: Category; title: string; hint: string }[] = [
  { value: 'personal', title: 'Personal vow', hint: 'Fixed days or japa count' },
  { value: 'festival', title: 'Festival / season', hint: 'Navaratri, Kartik, Ekadashi' },
  { value: 'collective', title: 'Collective', hint: 'Added by people / sangha' },
  { value: 'tithi', title: 'Special tithi', hint: 'Repeats on chosen tithis' },
]
const DEFAULT_LENGTH_DAYS = 39

/** Create or edit a sadhana or sankalpa. */
export function EntryForm({
  kind: initialKind,
  category: initialCategory = 'personal',
  editId,
  onDone,
  onBack,
  onCancel,
}: {
  kind: EntryKind
  category?: Category
  editId?: string
  onDone: () => void
  /** Go back to the list of entry types. Not given when editing. */
  onBack?: () => void
  onCancel: () => void
}) {
  const { diary, update } = useDiary()
  const editing = useMemo(() => diary.sadhanas.find((s) => s.id === editId), [diary.sadhanas, editId])
  const first = editing?.practices[0]
  const malaSize = malaSizeOf(diary.profile)
  const t = today()

  const [kind, setKind] = useState<EntryKind>(editing ? (categoryOf(editing.kind) ? 'sankalpa' : 'sadhana') : initialKind)
  const [category, setCategory] = useState<Category>(editing ? (categoryOf(editing.kind) ?? 'personal') : initialCategory)
  const [name, setName] = useState(first?.name ?? '')
  const [time, setTime] = useState(first?.time ?? '06:00')
  const [sitting, setSitting] = useState<string>(first?.sitting ?? 'morning')
  const target = useCountField(malaSize, first?.target ?? malaSize, (first?.unit as 'mala' | 'count' | undefined) ?? 'mala')
  const total = useCountField(malaSize, editing?.totalTarget ?? 0, 'count')
  const [purpose, setPurpose] = useState(editing?.purpose ?? '')
  const [notes, setNotes] = useState(editing?.note ?? '')
  const [startDate, setStartDate] = useState(editing?.startDate ?? t)
  const [endDate, setEndDate] = useState(
    editing ? (editing.endDate ?? '') : initialCategory === 'tithi' ? '' : addDays(t, DEFAULT_LENGTH_DAYS),
  )
  const [endTouched, setEndTouched] = useState(!!editing)
  const [quiet, setQuiet] = useState(editing ? !!editing.quiet : true)
  const [festival, setFestival] = useState(editing?.kind === 'festival' ? editing.name : '')
  const [sangha, setSangha] = useState(editing?.group ?? '')
  const [tithis, setTithis] = useState<number[]>(editing?.tithis ?? [])
  const [freq, setFreq] = useState<Frequency>(editing?.frequency ?? { type: 'daily' })
  const [occurrences, setOccurrences] = useState('')
  const [noteMode, setNoteMode] = useState<'type' | 'dictate'>('type')
  const [error, setError] = useState('')
  const dictation = useDictation((x) => setNotes((n) => appendText(n, x)))

  /* Muhurta names with today's real timings. */
  const sittingLabels = useMemo(() => {
    const p = dayInfo(t, diary.profile.location)
    return {
      'early-morning': `Early morning (Brahma muhurta · ${spanText(p.brahma, clock)})`,
      morning: `Morning (Sunrise ${clock(p.sunrise)})`,
      abhijit: `Abhijit Muhurta (${spanText(p.abhijit, clock)})`,
      evening: `Evening (Sunset ${clock(p.sunset)})`,
      night: 'Night (Nishita)',
    } satisfies Record<SittingKey, string>
  }, [t, diary.profile.location])

  const defaultEnd = (cat: Category, start: string, hasTotal: boolean) =>
    cat === 'tithi' || hasTotal ? '' : addDays(start, DEFAULT_LENGTH_DAYS)
  const pickCategory = (c: Category) => {
    setCategory(c)
    if (!endTouched) setEndDate(defaultEnd(c, startDate, total.count > 0))
  }
  const onTotalChange = (text: string) => {
    total.setText(text)
    if (!endTouched) setEndDate(defaultEnd(category, startDate, !!text))
  }
  const pickSitting = (s: string) => {
    setSitting(s)
    setTime(USUAL_TIME[s as SittingKey] ?? time)
  }
  const toggleTithi = (i: number) => setTithis((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i].sort((a, b) => a - b)))
  const toggleDay = (d: number) =>
    setFreq((f) => {
      const days = f.days ?? []
      return { type: 'weekdays', days: days.includes(d) ? days.filter((x) => x !== d) : [...days, d] }
    })
  const lastSitting = useMemo(() => {
    const n = parseInt(occurrences, 10)
    return n > 0 ? nthOccurrence(cleanFrequency(freq), kind === 'sankalpa' ? startDate : (editing?.startDate ?? t), n) : null
  }, [occurrences, freq, startDate, kind, editing, t])
  const pickMode = (m: 'type' | 'dictate') => {
    setNoteMode(m)
    if (m === 'dictate') dictation.start()
    else dictation.stop()
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    dictation.stop()
    const result = buildSadhana(
      {
        kind,
        category,
        name,
        note: notes,
        purpose,
        sitting,
        time,
        target: target.count,
        unit: target.unit,
        startDate,
        endDate,
        quiet,
        tithis,
        frequency: freq,
        occurrences: parseInt(occurrences, 10) || 0,
        totalTarget: total.count,
        festival,
        sangha,
      },
      editing,
      t,
      newId,
    )
    if (!result.ok) {
      setError(result.error)
      return
    }
    update((d) => {
      const i = d.sadhanas.findIndex((s) => s.id === result.sadhana.id)
      if (i >= 0) d.sadhanas[i] = result.sadhana as Sadhana
      else d.sadhanas.push(result.sadhana as Sadhana)
    })
    onDone()
  }

  return (
    <form onSubmit={submit} className="pt-md flex flex-col gap-md">
      <div>
        <p className={`${LABEL} mb-sm`}>Entry type</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-sm">
          {KINDS.map((k) => (
            <button
              key={k.value}
              type="button"
              aria-pressed={kind === k.value}
              onClick={() => setKind(k.value)}
              className={`text-left p-md rounded border ${kind === k.value ? 'bg-primary-soft border-primary text-on-primary-soft' : 'bg-surface-container-low border-outline-variant text-on-surface hover:bg-surface-container'}`}
            >
              <span className="font-title text-title-sm block">{k.title}</span>
              <span className={`font-body text-body-sm block mt-xs ${kind === k.value ? 'opacity-90' : 'text-on-surface-variant'}`}>
                {k.hint}
              </span>
            </button>
          ))}
        </div>
      </div>

      {kind === 'sankalpa' && (
        <div className="bg-surface-container-low rounded-md p-md border border-outline-variant flex flex-col gap-md">
          <div>
            <p className={`${LABEL} mb-xs`}>Sankalpa category</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-xs">
              {CATEGORIES.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  aria-pressed={category === c.value}
                  onClick={() => pickCategory(c.value)}
                  className={`px-md py-sm rounded border text-on-surface text-left ${category === c.value ? 'bg-surface-container-lowest border-primary' : 'bg-surface border-outline-variant hover:bg-surface-container'}`}
                >
                  <span className="font-label text-label-lg block">{c.title}</span>
                  <span className={`${HINT} block`}>{c.hint}</span>
                </button>
              ))}
            </div>
          </div>
          {category === 'festival' && (
            <div>
              <label htmlFor="entry-festival" className={`${LABEL} block mb-xs`}>
                Festival or season name
              </label>
              <input
                id="entry-festival"
                type="text"
                value={festival}
                onChange={(e) => setFestival(e.target.value)}
                placeholder="e.g. Margashirsha, Chaitra Navaratri, Shravana"
                className={INPUT}
              />
            </div>
          )}
          {category === 'collective' && (
            <div>
              <label htmlFor="entry-sangha" className={`${LABEL} block mb-xs`}>
                Sangha / group (added by people)
              </label>
              <input
                id="entry-sangha"
                type="text"
                value={sangha}
                onChange={(e) => setSangha(e.target.value)}
                placeholder="e.g. Sunday Satsang, Devi Sangha"
                className={INPUT}
              />
            </div>
          )}
          {category === 'tithi' && (
            <fieldset>
              <legend className={`${LABEL} mb-xs`}>Tithis</legend>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-xs max-h-48 overflow-y-auto p-sm rounded border border-outline-variant bg-surface-container-lowest">
                {TITHIS.map((n, i) => (
                  <label key={n} className="flex items-center gap-xs font-body text-body-sm">
                    <input
                      type="checkbox"
                      checked={tithis.includes(i)}
                      onChange={() => toggleTithi(i)}
                      className="rounded border-outline text-primary"
                    />
                    {n}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <div>
              <label htmlFor="entry-start-date" className={`${LABEL} block mb-xs`}>
                Start date
              </label>
              <input
                id="entry-start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={INPUT_MONO}
              />
            </div>
            <div>
              <label htmlFor="entry-end-date" className={`${LABEL} block mb-xs`}>
                End date
              </label>
              <input
                id="entry-end-date"
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value)
                  setEndTouched(true)
                }}
                className={INPUT_MONO}
              />
            </div>
          </div>
          <CountField
            field={{ ...total, setText: onTotalChange }}
            id="entry-total"
            label={() => 'Total japa target (optional)'}
            placeholder={(u) => (u === 'mala' ? 'e.g. 1000' : 'e.g. 100000')}
          />
          <label className="inline-flex items-center gap-sm cursor-pointer">
            <input
              type="checkbox"
              checked={quiet}
              onChange={(e) => setQuiet(e.target.checked)}
              className="rounded border-outline-variant text-primary focus:ring-primary"
            />
            <span className="font-body text-body-sm text-on-surface">If skipped on a day, do not highlight as missed</span>
          </label>
        </div>
      )}

      {!(kind === 'sankalpa' && category === 'tithi') && (
        <fieldset className="bg-surface-container-low rounded-md p-md border border-outline-variant flex flex-col gap-sm">
          <legend className={`${LABEL} px-xs`}>How often</legend>
          <div className="grid grid-cols-3 gap-xs">
            {(
              [
                ['daily', 'Every day'],
                ['weekdays', 'Chosen days'],
                ['interval', 'Every N days'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={freq.type === value}
                onClick={() =>
                  setFreq(value === 'daily' ? { type: 'daily' } : value === 'weekdays' ? { type: 'weekdays', days: freq.days ?? [] } : { type: 'interval', every: freq.every ?? 2 })
                }
                className={`px-sm py-xs rounded border font-label text-label-lg ${freq.type === value ? 'bg-surface-container-lowest border-primary' : 'bg-surface border-outline-variant hover:bg-surface-container'}`}
              >
                {label}
              </button>
            ))}
          </div>
          {freq.type === 'weekdays' && (
            <div role="group" aria-label="Days of the week" className="flex flex-wrap gap-xs">
              {WEEKDAY_SHORT.map((n, i) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={!!freq.days?.includes(i)}
                  onClick={() => toggleDay(i)}
                  className={`w-12 py-xs rounded border font-label text-label-lg ${freq.days?.includes(i) ? 'bg-primary text-on-primary border-primary' : 'bg-surface border-outline-variant hover:bg-surface-container'}`}
                >
                  {n}
                </button>
              ))}
            </div>
          )}
          {freq.type === 'interval' && (
            <label className="flex items-center gap-sm font-body text-body-md">
              Every
              <input
                type="number"
                min={2}
                max={365}
                value={freq.every ?? 2}
                onChange={(e) => setFreq({ type: 'interval', every: parseInt(e.target.value, 10) || 2 })}
                className={`${INPUT_MONO} w-20`}
                aria-label="Days between sittings"
              />
              days, counted from the start date
            </label>
          )}
          <label className="flex flex-wrap items-center gap-sm font-body text-body-md">
            Stop after
            <input
              type="number"
              min={1}
              max={3650}
              value={occurrences}
              onChange={(e) => setOccurrences(e.target.value)}
              placeholder="–"
              className={`${INPUT_MONO} w-20`}
              aria-label="Number of sittings before it ends"
            />
            sittings (optional)
          </label>
          <p className={HINT}>
            {lastSitting
              ? `The last sitting is on ${shortDate(lastSitting)}. This replaces the end date.`
              : freq.type === 'weekdays'
                ? 'For example, pick Thursday and stop after 16 sittings for a 16-week vow.'
                : 'Leave “Stop after” empty to run until the end date, or without end.'}
          </p>
        </fieldset>
      )}

      <div>
        <label htmlFor="entry-purpose" className={`${LABEL} block mb-xs`}>
          Purpose (optional)
        </label>
        <input
          id="entry-purpose"
          type="text"
          value={purpose}
          onChange={(e) => setPurpose(e.target.value)}
          placeholder="Why you are doing this"
          className={INPUT}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
        <div>
          <label htmlFor="entry-name" className={`${LABEL} block mb-xs`}>
            Practice or mantra
          </label>
          <input
            id="entry-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Lalita Sahasranama or Gayatri japa"
            className={INPUT}
          />
        </div>
        <div>
          <label htmlFor="entry-time" className={`${LABEL} block mb-xs`}>
            Scheduled or completed time
          </label>
          <input id="entry-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} className={INPUT_MONO} />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
        <CountField field={target} id="entry-target" min={0} label={(u) => (u === 'mala' ? 'How many malas?' : 'How many counts?')} />
        <div>
          <label htmlFor="entry-sitting" className={`${LABEL} block mb-xs`}>
            Muhurta / sitting
          </label>
          <select id="entry-sitting" value={sitting} onChange={(e) => pickSitting(e.target.value)} className={INPUT}>
            {SITTING_KEYS.map((k) => (
              <option key={k} value={k}>
                {sittingLabels[k]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-xs">
          <label htmlFor="entry-notes" className={LABEL}>
            Notes (optional)
          </label>
          <Segmented<'type' | 'dictate'>
            label="How to add notes"
            value={noteMode}
            onChange={pickMode}
            options={[
              { value: 'type', label: 'Type' },
              { value: 'dictate', label: 'Dictate' },
            ]}
          />
        </div>
        {noteMode === 'dictate' && (
          <div className="mb-sm p-sm rounded bg-primary-soft text-on-primary-soft flex items-center gap-sm">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              graphic_eq
            </span>
            <span className="font-body text-body-sm" role="status">
              {dictation.hint || 'Listening for dictation… speak your sankalpa or reflection.'}
            </span>
          </div>
        )}
        <textarea
          id="entry-notes"
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Reflections, sankalpa intention, or mantra count notes..."
          className={INPUT}
        />
      </div>

      <div className="pt-md border-t border-outline-variant flex items-center justify-between gap-md">
        <span role="alert" className="font-body text-body-sm text-tertiary">
          {error}
        </span>
        <div className="flex items-center gap-sm ml-auto">
          {onBack && (
            <button
              type="button"
              onClick={() => {
                dictation.stop()
                onBack()
              }}
              className={BTN_SECONDARY}
            >
              Back
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              dictation.stop()
              onCancel()
            }}
            className={BTN_SECONDARY}
          >
            Cancel
          </button>
          <button type="submit" className={BTN_PRIMARY}>
            Save entry
          </button>
        </div>
      </div>
    </form>
  )
}
