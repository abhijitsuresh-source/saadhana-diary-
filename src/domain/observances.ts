import { addDays } from './dates'
import { dayInfo } from './panchang'
import { KIND_LONG, TITHIS, isDue, isFinished } from './schedule'
import type { Diary, ISODate, Sadhana } from './types'

/** Tithis many people keep, by tithi number (0-29). */
const OBSERVANCES: Record<number, string> = {
  7: 'Ashtami',
  10: 'Ekadashi',
  12: 'Trayodashi (Pradosha)',
  14: 'Purnima',
  22: 'Krishna Ashtami',
  25: 'Ekadashi',
  27: 'Trayodashi (Pradosha)',
  29: 'Amavasya',
}

export interface UpcomingItem {
  date: ISODate
  title: string
  sub: string
  type: string
  sadhana?: Sadhana
}

/** The next 30 days of well-known tithis, plus the sadhanas that are about to start, end or fall due. */
export function upcomingDates(d: Diary, today: ISODate): UpcomingItem[] {
  const loc = d.profile.location
  const items: UpcomingItem[] = []
  for (let i = 1; i <= 30; i++) {
    const date = addDays(today, i)
    const t = dayInfo(date, loc).tithi
    const n = dayInfo(addDays(date, 1), loc).tithi
    // A short tithi that touches no sunrise is counted on the day it begins.
    const hit = [t, ...((n - t + 30) % 30 === 2 ? [(t + 1) % 30] : [])].find((x) => OBSERVANCES[x])
    if (hit !== undefined && dayInfo(addDays(date, -1), loc).tithi !== hit)
      items.push({ date, title: OBSERVANCES[hit]!, sub: TITHIS[hit]!, type: 'Special tithi' })
  }
  for (const s of d.sadhanas.filter((x) => !isFinished(x, today))) {
    if (s.tithis?.length) {
      for (let i = 1; i <= 45; i++) {
        const date = addDays(today, i)
        if (isDue(s, date, loc)) {
          items.push({ date, title: s.name, sub: 'Your tithi sadhana', type: 'Special tithi', sadhana: s })
          break
        }
      }
    } else if (s.startDate > today)
      items.push({ date: s.startDate, title: s.name, sub: 'Starts', type: KIND_LONG[s.kind] ?? '', sadhana: s })
    else if (s.endDate && s.endDate > today)
      items.push({ date: s.endDate, title: s.name, sub: 'Completes', type: KIND_LONG[s.kind] ?? '', sadhana: s })
  }
  return items.sort((a, b) => a.date.localeCompare(b.date))
}

const MONTHS = [
  'Chaitra',
  'Vaishakha',
  'Jyeshtha',
  'Ashadha',
  'Shravana',
  'Bhadrapada',
  'Ashwina',
  'Kartika',
  'Margashirsha',
  'Pausha',
  'Magha',
  'Phalguna',
]

/** The lunar month's name. The library gives the purnimanta name; amanta shifts the dark fortnight back by one. */
export function masaName(masa: string, tithi: number, system: string | undefined): string {
  const i = MONTHS.indexOf(masa)
  return system === 'amanta' && tithi >= 15 && i >= 0 ? MONTHS[(i + 11) % 12]! : masa
}
