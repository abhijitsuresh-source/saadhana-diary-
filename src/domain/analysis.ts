import { addDays, today as todayIST } from './dates'
import { DEFAULT_MALA } from './format'
import { doneOn, isDue, isFinished, totalDone } from './schedule'
import type { Diary, ISODate } from './types'

export interface Analysis {
  withProgress: number
  loggedSittings: number
  seasonal: number
  fulfilled: number
  endedEarly: number
  skipped: number
  japaTotal: number
  japaByMantra: { name: string; count: number; malas: number | null }[]
  byDeity: { name: string; sadhanas: string[] }[]
}

/** Which deity a practice is for, guessed from words in its name. */
const DEITIES: [string, RegExp][] = [
  ['Shiva', /shiv|mrityun|bhairav|rudra|panchakshar/i],
  ['Devi', /devi|durga|lalit|tara|kali|navarn|chandi/i],
  ['Gayatri / Savitri', /gayatri|savitr/i],
  ['Vishnu & Hanuman', /vishnu|hanuman|rama|krishna|narayan/i],
  ['Ganesha', /ganesh|ganapat/i],
  ['Skanda', /skanda|murug|vel\b|subrahm/i],
]

export function analyse(d: Diary, today: ISODate = todayIST()): Analysis {
  const logs = Object.values(d.logs).flatMap((day) => Object.values(day))
  const closed = d.sadhanas.filter((s) => isFinished(s, today))
  const fulfilled = closed.filter((s) => {
    if (s.totalTarget) return totalDone(s, d) >= s.totalTarget
    const last = s.completedOn || s.endDate
    if (!last) return true
    for (let date = s.startDate; date <= last; date = addDays(date, 1))
      if (isDue(s, date, d.profile.location) && !doneOn(d, s, date)) return false
    return true
  }).length

  const japa: Record<string, number> = {}
  const add = (name: string | undefined, n: number | undefined) => {
    if (name && n) japa[name] = (japa[name] || 0) + n
  }
  for (const s of d.sadhanas)
    for (const p of s.practices) for (const day of Object.values(d.logs)) if (day[p.id]?.status === 'done') add(p.name, day[p.id]!.count)
  for (const e of d.entries) add(e.mantra || 'Unnamed japa', e.count)
  const size = Number(d.profile.malaSize) || DEFAULT_MALA

  const groups: Record<string, string[]> = {}
  for (const s of d.sadhanas) {
    const text = `${s.name} ${s.practices.map((p) => p.name).join(' ')}`
    const hit = DEITIES.find(([, re]) => re.test(text))?.[0] ?? 'Other'
    ;(groups[hit] ??= []).push(s.name)
  }

  return {
    withProgress: d.sadhanas.filter((s) => totalDone(s, d) > 0).length,
    loggedSittings: logs.filter((l) => l.status === 'done').length,
    seasonal: d.sadhanas.filter((s) => s.kind === 'festival' || s.kind === 'tithi').length,
    fulfilled,
    endedEarly: closed.length - fulfilled,
    skipped: logs.filter((l) => l.status === 'skipped').length,
    japaTotal: Object.values(japa).reduce((a, b) => a + b, 0),
    japaByMantra: Object.entries(japa)
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count, malas: count >= size ? Math.round((count / size) * 10) / 10 : null })),
    byDeity: Object.entries(groups).map(([name, sadhanas]) => ({ name, sadhanas })),
  }
}
