import { addDays, between, today as todayIST } from './dates'
import { dayInfo } from './panchang'
import type { DayLog, Diary, Frequency, ISODate, Sadhana } from './types'

export const SHUKLA = [
  'Pratipada',
  'Dwitiya',
  'Tritiya',
  'Chaturthi',
  'Panchami',
  'Shashthi',
  'Saptami',
  'Ashtami',
  'Navami',
  'Dashami',
  'Ekadashi',
  'Dwadashi',
  'Trayodashi',
  'Chaturdashi',
]
/** All 30 tithis, indexed 0-29. */
export const TITHIS: string[] = [...SHUKLA.map((n) => 'Shukla ' + n), 'Purnima', ...SHUKLA.map((n) => 'Krishna ' + n), 'Amavasya']

export type SittingKey = 'early-morning' | 'morning' | 'abhijit' | 'evening' | 'night'
export const SITTING_KEYS: SittingKey[] = ['early-morning', 'morning', 'abhijit', 'evening', 'night']
/** Muhurta names shown on the Today cards. */
export const SITTING_TITLE: Record<SittingKey, string> = {
  'early-morning': 'Early morning',
  morning: 'Morning',
  abhijit: 'Abhijit Muhurta',
  evening: 'Evening',
  night: 'Night',
}
export const SITTING_NAME: Record<SittingKey, string> = {
  'early-morning': 'Brahma muhurta',
  morning: 'Pratah sandhya',
  abhijit: 'Midday',
  evening: 'Sayam sandhya',
  night: 'Ratri',
}
/** Longer names used in lists. */
export const SITTING_LONG: Record<string, string> = {
  'early-morning': 'Early morning',
  morning: 'Morning',
  abhijit: 'Abhijit Muhurta',
  evening: 'Evening',
  night: 'Night',
}
/** When people usually sit, used to suggest a time. */
export const USUAL_TIME: Record<SittingKey, string> = {
  'early-morning': '05:00',
  morning: '06:00',
  abhijit: '12:00',
  evening: '18:30',
  night: '21:00',
}

export const KIND_SHORT: Record<string, string> = {
  daily: 'Daily',
  tithi: 'Special tithi',
  purpose: 'Purpose-specific',
  sankalpa: 'Sankalpa',
  festival: 'Festival / season',
  collective: 'Collective',
}
export const KIND_LONG: Record<string, string> = {
  daily: 'Daily (Nitya)',
  purpose: 'Purpose-specific',
  tithi: 'Special tithi',
  sankalpa: 'Sankalpa-based',
  festival: 'Festival / season',
  collective: 'Collective',
}

export const logOf = (d: Diary, date: ISODate, practiceId: string): DayLog | undefined => d.logs[date]?.[practiceId]
export const doneOn = (d: Diary, s: Sadhana, date: ISODate): boolean => s.practices.every((p) => logOf(d, date, p.id)?.status === 'done')

/** Does this tithi sadhana fall on the date? A short tithi that touches no sunrise counts on the day it begins. */
export function tithiHit(s: Sadhana, date: ISODate, location: string | undefined): boolean {
  const tithis = s.tithis ?? []
  const now = dayInfo(date, location).tithi
  if (tithis.includes(now)) return true
  const next = dayInfo(addDays(date, 1), location).tithi
  return (next - now + 30) % 30 === 2 && tithis.includes((now + 1) % 30)
}

export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
/** 0 = Sunday. */
export const weekdayOf = (date: ISODate): number => new Date(date + 'T00:00:00Z').getUTCDay()

/** Does the repeat rule (every day, chosen weekdays, every N days) include this date? Dates are not range-checked here. */
export function onFrequency(f: Frequency | undefined, start: ISODate, date: ISODate): boolean {
  if (!f || f.type === 'daily') return true
  if (f.type === 'weekdays') return !f.days?.length || f.days.includes(weekdayOf(date))
  if (f.type === 'interval') return between(start, date) % Math.max(1, Math.floor(f.every || 1)) === 0
  return true
}

/** 'Every Thursday', 'Every Mon, Wed', 'Every 3 days'; empty for every day. */
export function frequencyText(f: Frequency | undefined): string {
  if (!f || f.type === 'daily') return ''
  if (f.type === 'interval') return (f.every ?? 1) <= 1 ? '' : `Every ${f.every} days`
  const days = [...(f.days ?? [])].sort((a, b) => a - b)
  if (!days.length || days.length === 7) return ''
  return 'Every ' + (days.length === 1 ? WEEKDAY_LONG[days[0]!] : days.map((d) => WEEKDAY_SHORT[d]).join(', '))
}

/** The date of the nth sitting (1-based) under a repeat rule, counting from `start`. Null if it never gets there. */
export function nthOccurrence(f: Frequency | undefined, start: ISODate, n: number): ISODate | null {
  let seen = 0
  for (let i = 0, d = start; i < 3700; i++, d = addDays(start, i)) {
    if (onFrequency(f, start, d) && ++seen === n) return d
  }
  return null
}

/** Is the sadhana scheduled on this date? */
export const isDue = (s: Sadhana, date: ISODate, location: string | undefined): boolean =>
  date >= s.startDate &&
  (!s.endDate || date <= s.endDate) &&
  (!s.completedOn || date <= s.completedOn) &&
  onFrequency(s.frequency, s.startDate, date) &&
  (!s.tithis || !s.tithis.length || tithiHit(s, date, location))

export const isFinished = (s: Sadhana, today: ISODate = todayIST()): boolean => !!s.completedOn || (!!s.endDate && s.endDate < today)

/** Everything counted so far for a sadhana (only practices marked done). */
export function totalDone(s: Sadhana, d: Pick<Diary, 'logs'>): number {
  const ids = new Set(s.practices.map((p) => p.id))
  let n = 0
  for (const day of Object.values(d.logs)) for (const [id, l] of Object.entries(day)) if (ids.has(id) && l.status === 'done') n += l.count
  return n
}

/**
 * Keep the diary consistent after any change (mutates the draft it is given):
 * - remember when the diary was started
 * - a count-based sankalpa closes on the day its total is reached, and reopens if a count is reduced
 */
export function reconcile(d: Diary, today: ISODate = todayIST()): void {
  d.since = d.since || today
  for (const s of d.sadhanas) {
    if (!s.totalTarget) continue
    if (totalDone(s, d) >= s.totalTarget) {
      if (!s.completedOn) {
        s.completedOn = today
        s.autoDone = true
      }
    } else if (s.autoDone) {
      delete s.completedOn
      delete s.autoDone
    }
  }
}

/** Dates a sadhana was due, from its start up to when it ended or today (capped, to keep it quick). */
export function dueDays(s: Sadhana, location: string | undefined, today: ISODate): ISODate[] {
  const out: ISODate[] = []
  const end = [s.endDate, s.completedOn, today].filter((x): x is ISODate => !!x).sort()[0]!
  for (let d = s.startDate; d <= end && out.length < 1000; d = addDays(d, 1)) if (isDue(s, d, location)) out.push(d)
  return out
}

/** The next date (up to `within` days after `from`) a sadhana is due. */
export function nextDue(s: Sadhana, from: ISODate, location: string | undefined, within = 45): ISODate | null {
  for (let i = 1; i <= within; i++) {
    const d = addDays(from, i)
    if (isDue(s, d, location)) return d
  }
  return null
}

/** Was something due on a past date and left undone, by a sadhana that counts misses? */
export const isMissed = (d: Diary, date: ISODate, today: ISODate): boolean =>
  date < today && d.sadhanas.some((s) => !s.quiet && isDue(s, date, d.profile.location) && !doneOn(d, s, date))

/** The Today calendar's stricter-looking rule: missed only if nothing at all was done for a sadhana that was due. */
export const isMissedOnToday = (d: Diary, date: ISODate, today: ISODate): boolean =>
  date < today &&
  d.sadhanas.some(
    (s) => !s.quiet && isDue(s, date, d.profile.location) && s.practices.every((p) => logOf(d, date, p.id)?.status !== 'done'),
  )
