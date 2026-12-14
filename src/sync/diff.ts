import type { EntryRow, LogRow, PracticeRow, ProfileRow, Rows, SadhanaRow, TimeRow } from './rows'
import { clone, stable } from './rows'

/* What goes over the wire: rows to write, and the keys of rows to remove. */
export interface IdKey {
  id: string
}
export interface LogKey {
  log_date: string
  practice_id: string
}
export interface TimeKey {
  log_date: string
  sitting: string
}

export interface Payload {
  up: { sadhanas: SadhanaRow[]; practices: PracticeRow[]; logs: LogRow[]; entries: EntryRow[]; times: TimeRow[] }
  del: { sadhanas: IdKey[]; practices: IdKey[]; logs: LogKey[]; entries: IdKey[]; times: TimeKey[] }
  profile?: ProfileRow
}

function diffTable<R, K>(prev: Record<string, R>, next: Record<string, R>, keyOf: (r: R) => K) {
  const up: R[] = []
  const del: K[] = []
  for (const [k, row] of Object.entries(next)) {
    const old = prev[k]
    if (!old || stable(old) !== stable(row)) up.push(row)
  }
  for (const [k, row] of Object.entries(prev)) if (!next[k]) del.push(keyOf(row))
  return { up, del }
}

const idOf = (r: { id: string }): IdKey => ({ id: r.id })

/** Work out exactly which rows changed between the last saved state and the current one. */
export function diff(prev: Rows, next: Rows): { payload: Payload; empty: boolean; count: number } {
  const sadhanas = diffTable(prev.sadhanas, next.sadhanas, idOf)
  const practices = diffTable(prev.practices, next.practices, idOf)
  const logs = diffTable(prev.logs, next.logs, (r): LogKey => ({ log_date: r.log_date, practice_id: r.practice_id }))
  const entries = diffTable(prev.entries, next.entries, idOf)
  const times = diffTable(prev.times, next.times, (r): TimeKey => ({ log_date: r.log_date, sitting: r.sitting }))
  const payload: Payload = {
    up: { sadhanas: sadhanas.up, practices: practices.up, logs: logs.up, entries: entries.up, times: times.up },
    del: { sadhanas: sadhanas.del, practices: practices.del, logs: logs.del, entries: entries.del, times: times.del },
  }
  let count = [sadhanas, practices, logs, entries, times].reduce((n, t) => n + t.up.length + t.del.length, 0)
  if (next.profile && stable(prev.profile) !== stable(next.profile)) {
    payload.profile = next.profile
    count++
  }
  return { payload, empty: count === 0, count }
}

const emptyUp = (): Payload['up'] => ({ sadhanas: [], practices: [], logs: [], entries: [], times: [] })
const emptyDel = (): Payload['del'] => ({ sadhanas: [], practices: [], logs: [], entries: [], times: [] })

/** Split a big payload so each request stays small. Parents (sadhanas, practices) go in the first request. */
export function chunk(payload: Payload, size = 1500): Payload[] {
  const head: Payload = {
    up: { ...emptyUp(), sadhanas: payload.up.sadhanas, practices: payload.up.practices, times: payload.up.times },
    del: payload.del,
  }
  if (payload.profile) head.profile = payload.profile
  const out = [head]
  for (const t of ['logs', 'entries'] as const) {
    for (let i = 0; i < payload.up[t].length; i += size) {
      const up = emptyUp()
      if (t === 'logs') up.logs = payload.up.logs.slice(i, i + size)
      else up.entries = payload.up.entries.slice(i, i + size)
      out.push({ up, del: emptyDel() })
    }
  }
  return out
}

/** Record in the snapshot exactly what a successful request contained. */
export function applyChunk(snapshot: Rows, c: Payload): Rows {
  const s = clone(snapshot)
  if (c.profile) s.profile = clone(c.profile)
  for (const r of c.del.sadhanas) delete s.sadhanas[r.id]
  for (const r of c.del.practices) delete s.practices[r.id]
  for (const r of c.del.logs) delete s.logs[r.log_date + '|' + r.practice_id]
  for (const r of c.del.entries) delete s.entries[r.id]
  for (const r of c.del.times) delete s.times[r.log_date + '|' + r.sitting]
  for (const r of c.up.sadhanas) s.sadhanas[r.id] = clone(r)
  for (const r of c.up.practices) s.practices[r.id] = clone(r)
  for (const r of c.up.logs) s.logs[r.log_date + '|' + r.practice_id] = clone(r)
  for (const r of c.up.entries) s.entries[r.id] = clone(r)
  for (const r of c.up.times) s.times[r.log_date + '|' + r.sitting] = clone(r)
  // Deleting a sadhana removes its practices, and their logs, on the server too.
  for (const r of c.del.sadhanas) {
    for (const [k, p] of Object.entries(s.practices)) if (p.sadhana_id === r.id) delete s.practices[k]
  }
  for (const [k, l] of Object.entries(s.logs)) if (!s.practices[l.practice_id]) delete s.logs[k]
  return s
}
