import type { Diary } from '../domain/types'
import { clone } from './rows'

/** True when there is nothing in the diary worth keeping or syncing. */
export const isEmpty = (d: Partial<Diary> | null | undefined): boolean =>
  !d || (!(d.sadhanas ?? []).length && !(d.entries ?? []).length && !Object.keys(d.logs ?? {}).length)

/**
 * Bring an older diary saved only in this browser into an account's diary.
 * Nothing already in the account is overwritten.
 */
export function mergeLegacy(server: Diary, legacyInput: Partial<Diary> | null | undefined): { data: Diary; added: number } {
  const out = clone(server)
  const legacy = legacyInput ?? {}
  const sadhanaIds = new Set(out.sadhanas.map((s) => s.id))
  const practiceIds = new Set(out.sadhanas.flatMap((s) => s.practices.map((p) => p.id)))
  let added = 0

  for (const s of legacy.sadhanas ?? []) {
    if (!s || sadhanaIds.has(s.id) || (s.practices ?? []).some((p) => practiceIds.has(p.id))) continue
    out.sadhanas.push(clone(s))
    sadhanaIds.add(s.id)
    for (const p of s.practices ?? []) practiceIds.add(p.id)
    added++
  }

  const known = new Set(out.sadhanas.flatMap((s) => s.practices.map((p) => p.id)))
  for (const [date, day] of Object.entries(legacy.logs ?? {})) {
    for (const [pid, l] of Object.entries(day ?? {})) {
      if (!known.has(pid)) continue
      const d = (out.logs[date] ??= {})
      if (!d[pid]) {
        d[pid] = clone(l)
        added++
      }
    }
  }

  const entryIds = new Set(out.entries.map((e) => e.id))
  for (const e of legacy.entries ?? [])
    if (e && !entryIds.has(e.id)) {
      out.entries.push(clone(e))
      added++
    }

  for (const [date, day] of Object.entries(legacy.times ?? {})) {
    const d = (out.times[date] ??= {})
    for (const [k, v] of Object.entries(day ?? {})) if (v && !d[k]) d[k] = v
  }

  for (const [k, v] of Object.entries(legacy.profile ?? {})) {
    if (k === 'bgImage' || k === 'bgPath') continue
    if (v && !out.profile[k]) out.profile[k] = v
  }
  if (legacy.since && (!out.since || legacy.since < out.since)) out.since = legacy.since
  return { data: out, added }
}
