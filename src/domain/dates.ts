import type { ISODate } from './types'

/* Every date in the app is a calendar date in Indian time ('YYYY-MM-DD'), no matter where the device is. */
const TZ = 'Asia/Kolkata'
const IST_DATE = new Intl.DateTimeFormat('en-CA', { timeZone: TZ })

export const today = (): ISODate => IST_DATE.format(new Date())

export function addDays(d: ISODate, n: number): ISODate {
  const x = new Date(d + 'T00:00:00Z')
  x.setUTCDate(x.getUTCDate() + n)
  return x.toISOString().slice(0, 10)
}

/** Whole days from a to b (negative if b is earlier). */
export const between = (a: ISODate, b: ISODate): number => Math.round((Date.parse(b) - Date.parse(a)) / 86400000)

export const fmtDate = (d: ISODate, opts: Intl.DateTimeFormatOptions): string =>
  new Date(d + 'T12:00:00+05:30').toLocaleDateString('en-GB', { timeZone: TZ, ...opts })

/** '6:18 AM' in Indian time; empty for a missing time. */
export const clock = (d: Date | string | number | null | undefined): string =>
  d == null ? '' : new Date(d).toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' })

/** 'HH:MM' (24 hour) -> '6:05 PM'. */
export function hhmm12(v: string | undefined): string {
  if (!v) return ''
  const [h = 0, m = 0] = v.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`
}

/** Current local time as 'HH:MM', for stamping a log. */
export const nowHHMM = (): string => new Date().toTimeString().slice(0, 5)

/** 'Thursday, 10 December 2026'. */
export const longDate = (d: ISODate): string =>
  fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).replace(/^(\w+) /, '$1, ')
/** 'Thu, 10 Dec'. */
export const shortDate = (d: ISODate): string => fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' })
/** '10 Dec 2026'. */
export const dayMonthYear = (d: ISODate): string => fmtDate(d, { day: 'numeric', month: 'short', year: 'numeric' })
/** 'December 2026'. */
export const monthYear = (d: ISODate): string => fmtDate(d, { month: 'long', year: 'numeric' })

export const daysInMonth = (month: string): number => {
  const first = new Date(month + '-01T00:00:00Z')
  return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
}
/** 0 = Sunday. */
export const weekdayOfFirst = (month: string): number => new Date(month + '-01T00:00:00Z').getUTCDay()

/** The month before or after 'YYYY-MM'. */
export function shiftMonth(month: string, step: number): string {
  const d = new Date(month + '-01T00:00:00Z')
  d.setUTCMonth(d.getUTCMonth() + step)
  return d.toISOString().slice(0, 7)
}

export const newId = (): string => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
