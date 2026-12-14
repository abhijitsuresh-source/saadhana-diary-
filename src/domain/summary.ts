import { clock, fmtDate } from './dates'
import { dayInfo } from './panchang'
import { TITHIS } from './schedule'
import type { ISODate } from './types'

const IST_DATE = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' })

/** "Shukla Tritiya (until 4:48 PM)" — and the date too if the tithi ends on a later day. */
export function tithiText(date: ISODate, location: string | undefined): string {
  const p = dayInfo(date, location)
  const ends = p.tithiEnds
  if (!ends) return TITHIS[p.tithi] ?? ''
  const endDay = IST_DATE.format(ends)
  return `${TITHIS[p.tithi]} (until ${clock(ends)}${endDay === date ? '' : ', ' + fmtDate(endDay, { day: 'numeric', month: 'short' })})`
}
