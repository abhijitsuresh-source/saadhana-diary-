import type { Diary, ISODate } from '../domain/types'

type Extra = Record<string, unknown>

/* ------------------------------------------------------------ database row shapes */
export interface ProfileRow {
  name: string
  age: number | null
  tradition: string
  location: string
  system: string
  mala_size: number | null
  display: string
  bg_path: string | null
  bg_transparency: number | null
  since: ISODate | null
  extra: Extra
}
export interface SadhanaRow {
  id: string
  name: string
  kind: string
  note: string
  purpose: string | null
  grp: string | null
  start_date: ISODate
  end_date: ISODate | null
  quiet: boolean
  tithis: number[] | null
  total_target: number | null
  completed_on: ISODate | null
  auto_done: boolean
  closing: string | null
  extra: Extra
}
export interface PracticeRow {
  id: string
  sadhana_id: string
  position: number
  name: string
  target: number
  unit: string
  sitting: string
  time: string
  extra: Extra
}
export interface LogRow {
  log_date: ISODate
  practice_id: string
  status: string
  count: number
  time: string
  extra: Extra
}
export interface EntryRow {
  id: string
  entry_date: ISODate
  mantra: string
  count: number | null
  note: string
  extra: Extra
}
export interface TimeRow {
  log_date: ISODate
  sitting: string
  time: string
}

/** The whole diary as rows, keyed so two copies can be compared row by row. */
export interface Rows {
  profile: ProfileRow | null
  sadhanas: Record<string, SadhanaRow>
  practices: Record<string, PracticeRow>
  logs: Record<string, LogRow> // key: date|practiceId
  entries: Record<string, EntryRow>
  times: Record<string, TimeRow> // key: date|sitting
}

/** What the database returns for sync_pull. */
export interface PullPayload {
  profile: ProfileRow | null
  sadhanas: SadhanaRow[]
  practices: PracticeRow[]
  logs: LogRow[]
  entries: EntryRow[]
  times: TimeRow[]
}

export const emptyRows = (): Rows => ({ profile: null, sadhanas: {}, practices: {}, logs: {}, entries: {}, times: {} })

/* ------------------------------------------------------------ small coercions */
const DATE = /^\d{4}-\d{2}-\d{2}$/
export const isDate = (v: unknown): v is ISODate => typeof v === 'string' && DATE.test(v)
const clip = (v: unknown, n: number): string => String(v == null ? '' : v).slice(0, n)
const optStr = (v: unknown, n: number): string | null => (v === undefined || v === null ? null : clip(v, n))
const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : parseFloat(String(v))
  return Number.isFinite(n) ? n : null
}
const intIn = (v: unknown, lo: number, hi: number): number | null => {
  const n = num(v)
  if (n === null) return null
  const r = Math.round(n)
  return r < lo || r > hi ? null : r
}
const nonNeg = (v: unknown): number | null => {
  const n = num(v)
  return n === null ? null : Math.max(0, Math.round(n))
}

const KNOWN = {
  sadhana: [
    'id',
    'name',
    'note',
    'kind',
    'startDate',
    'endDate',
    'quiet',
    'tithis',
    'totalTarget',
    'group',
    'purpose',
    'completedOn',
    'autoDone',
    'closing',
    'practices',
  ],
  practice: ['id', 'name', 'target', 'unit', 'sitting', 'time'],
  log: ['status', 'count', 'time'],
  entry: ['id', 'date', 'mantra', 'count', 'note'],
  profile: ['name', 'age', 'tradition', 'location', 'system', 'malaSize', 'display', 'bgImage', 'bgPath', 'bgTransparency'],
} as const

const extras = (obj: object | null | undefined, known: readonly string[]): Extra => {
  const out: Extra = {}
  for (const [k, v] of Object.entries(obj ?? {})) {
    if (known.includes(k) || v === undefined || typeof v === 'function') continue
    out[k] = v
  }
  return out
}

/** A canonical string for any value, so two equal things always compare equal. */
export function stable(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']'
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    return (
      '{' +
      Object.keys(o)
        .sort()
        .map((k) => JSON.stringify(k) + ':' + stable(o[k]))
        .join(',') +
      '}'
    )
  }
  return JSON.stringify(v === undefined ? null : v)
}

export const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T

/* ------------------------------------------------------------ diary -> rows */
export function toRowsWithReport(input: Partial<Diary> | null | undefined): { rows: Rows; skipped: number } {
  const rows = emptyRows()
  let skipped = 0
  const data = input ?? {}
  const pr = data.profile ?? {}
  rows.profile = {
    name: clip(pr.name, 200),
    age: intIn(pr.age, 1, 120),
    tradition: clip(pr.tradition, 300),
    location: clip(pr.location, 200),
    system: clip(pr.system, 40),
    mala_size: intIn(pr.malaSize, 1, 100000),
    display: clip(pr.display, 40),
    bg_path: pr.bgImage && pr.bgPath ? clip(pr.bgPath, 300) : null,
    bg_transparency: intIn(pr.bgTransparency, 0, 100),
    since: isDate(data.since) ? data.since : null,
    extra: extras(pr, KNOWN.profile),
  }

  for (const s of data.sadhanas ?? []) {
    if (!s || s.id == null || !isDate(s.startDate)) {
      skipped++
      continue
    }
    const id = clip(s.id, 64)
    rows.sadhanas[id] = {
      id,
      name: clip(s.name, 500),
      kind: clip(s.kind || 'daily', 40),
      note: clip(s.note, 20000),
      purpose: optStr(s.purpose, 2000),
      grp: optStr(s.group, 300),
      start_date: s.startDate,
      end_date: isDate(s.endDate) && s.endDate >= s.startDate ? s.endDate : null,
      quiet: !!s.quiet,
      tithis: Array.isArray(s.tithis)
        ? s.tithis
            .map(num)
            .filter((n): n is number => n !== null && n >= 0 && n < 30)
            .slice(0, 30)
        : null,
      total_target: nonNeg(s.totalTarget),
      completed_on: isDate(s.completedOn) ? s.completedOn : null,
      auto_done: !!s.autoDone,
      closing: optStr(s.closing, 20000),
      extra: extras(s, KNOWN.sadhana),
    }
    ;(s.practices ?? []).forEach((p, i) => {
      if (!p || p.id == null) {
        skipped++
        return
      }
      const pid = clip(p.id, 64)
      rows.practices[pid] = {
        id: pid,
        sadhana_id: id,
        position: i,
        name: clip(p.name, 500),
        target: nonNeg(p.target) || 0,
        unit: clip(p.unit || 'count', 20),
        sitting: clip(p.sitting, 40),
        time: clip(p.time, 8),
        extra: extras(p, KNOWN.practice),
      }
    })
  }

  for (const [date, day] of Object.entries(data.logs ?? {})) {
    if (!isDate(date) || !day) continue
    for (const [pid, l] of Object.entries(day)) {
      if (!l || !rows.practices[pid]) {
        if (l) skipped++
        continue
      } // orphan log: its practice is gone
      rows.logs[date + '|' + pid] = {
        log_date: date,
        practice_id: pid,
        status: clip(l.status || 'done', 20),
        count: nonNeg(l.count) || 0,
        time: clip(l.time, 8),
        extra: extras(l, KNOWN.log),
      }
    }
  }

  for (const e of data.entries ?? []) {
    if (!e || e.id == null || !isDate(e.date)) {
      skipped++
      continue
    }
    const id = clip(e.id, 64)
    rows.entries[id] = {
      id,
      entry_date: e.date,
      mantra: clip(e.mantra, 500),
      count: nonNeg(e.count),
      note: clip(e.note, 20000),
      extra: extras(e, KNOWN.entry),
    }
  }

  for (const [date, day] of Object.entries(data.times ?? {})) {
    if (!isDate(date) || !day) continue
    for (const [sitting, v] of Object.entries(day)) {
      if (!v || typeof v !== 'string') continue
      rows.times[date + '|' + sitting] = { log_date: date, sitting: clip(sitting, 40), time: clip(v, 8) }
    }
  }
  return { rows, skipped }
}

export const toRows = (data: Partial<Diary> | null | undefined): Rows => toRowsWithReport(data).rows

/* ------------------------------------------------------------ rows -> diary */
const byId = <T extends { id: string }>(a: T, b: T) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

export function fromPull(input: Partial<PullPayload> | null | undefined): Diary {
  const pull = input ?? {}
  const data: Diary = { sadhanas: [], logs: {}, entries: [], times: {}, profile: {} }
  const p = pull.profile
  if (p) {
    const set = (k: string, v: unknown) => {
      if (v !== null && v !== undefined && v !== '') data.profile[k] = v
    }
    set('name', p.name)
    set('age', p.age)
    set('tradition', p.tradition)
    set('location', p.location)
    set('system', p.system)
    set('malaSize', p.mala_size)
    set('display', p.display)
    set('bgTransparency', p.bg_transparency)
    set('bgPath', p.bg_path)
    Object.assign(data.profile, p.extra ?? {})
    if (p.since) data.since = p.since
  }
  const practicesBySadhana: Record<string, PracticeRow[]> = {}
  for (const r of pull.practices ?? []) (practicesBySadhana[r.sadhana_id] ??= []).push(r)

  for (const r of [...(pull.sadhanas ?? [])].sort(byId)) {
    const s: Diary['sadhanas'][number] = {
      ...r.extra,
      id: r.id,
      name: r.name,
      kind: r.kind,
      startDate: r.start_date,
      practices: [],
    }
    if (r.note) s.note = r.note
    if (r.purpose !== null) s.purpose = r.purpose
    if (r.grp !== null) s.group = r.grp
    if (r.end_date) s.endDate = r.end_date
    if (r.quiet) s.quiet = true
    if (r.tithis !== null) s.tithis = r.tithis
    if (r.total_target !== null) s.totalTarget = r.total_target
    if (r.completed_on) s.completedOn = r.completed_on
    if (r.auto_done) s.autoDone = true
    if (r.closing !== null) s.closing = r.closing
    s.practices = [...(practicesBySadhana[r.id] ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((x) => ({ ...x.extra, id: x.id, name: x.name, target: x.target, unit: x.unit, sitting: x.sitting, time: x.time }))
    data.sadhanas.push(s)
  }
  for (const l of pull.logs ?? []) {
    const day = (data.logs[l.log_date] ??= {})
    day[l.practice_id] = { ...l.extra, status: l.status, count: l.count, time: l.time }
  }
  for (const e of [...(pull.entries ?? [])].sort(byId)) {
    const o: Diary['entries'][number] = { ...e.extra, id: e.id, date: e.entry_date, mantra: e.mantra, note: e.note }
    if (e.count !== null) o.count = e.count
    data.entries.push(o)
  }
  for (const t of pull.times ?? []) (data.times[t.log_date] ??= {})[t.sitting] = t.time
  return data
}
