import type { ISODate, Practice, Sadhana } from '../domain/types'

export type Category = 'personal' | 'festival' | 'collective' | 'tithi'
export type EntryKind = 'sadhana' | 'sankalpa'

export interface SadhanaForm {
  kind: EntryKind
  category: Category
  name: string
  note: string
  purpose: string
  sitting: string
  time: string
  /** The practice target, already converted to counts. */
  target: number
  unit: 'mala' | 'count'
  startDate: ISODate
  endDate: ISODate
  quiet: boolean
  tithis: number[]
  /** Total japa for the whole sankalpa, in counts (0 = none). */
  totalTarget: number
  festival: string
  sangha: string
}

export type BuildResult = { ok: true; sadhana: Sadhana } | { ok: false; error: string }

/** Which sankalpa category a saved sadhana belongs to, or null if it is a plain sadhana. */
export const categoryOf = (kind: string): Category | null =>
  (({ sankalpa: 'personal', festival: 'festival', collective: 'collective', tithi: 'tithi' }) as Record<string, Category>)[kind] ?? null

/**
 * Turn the form into a sadhana, or say what is wrong. When editing, everything the form does not
 * touch is kept as it was (including fields this version of the app does not know about).
 */
export function buildSadhana(v: SadhanaForm, old: Sadhana | undefined, today: ISODate, newId: () => string): BuildResult {
  const name = v.name.trim()
  if (!name || v.target < 1) return { ok: false, error: 'Add the practice and its target.' }

  const s: Sadhana = old ? { ...old, practices: [...old.practices] } : { id: newId(), name, kind: 'daily', startDate: today, practices: [] }
  const first: Practice = {
    ...(old?.practices[0] ?? { id: newId() }),
    name,
    target: v.target,
    unit: v.unit,
    sitting: v.sitting,
    time: v.time,
  } as Practice
  s.practices[0] = first
  s.name = name
  s.note = v.note.trim()

  if (v.kind === 'sankalpa') {
    if (!v.startDate || (v.endDate && v.endDate < v.startDate)) return { ok: false, error: 'Check the start and end dates.' }
    s.kind = v.category === 'personal' ? 'sankalpa' : v.category
    s.startDate = v.startDate
    set(s, 'endDate', v.endDate || undefined)
    s.quiet = v.quiet
    if (v.category === 'tithi') {
      if (!v.tithis.length) return { ok: false, error: 'Choose at least one tithi.' }
      s.tithis = [...v.tithis]
    } else delete s.tithis
    set(s, 'totalTarget', v.totalTarget || undefined)
    if (v.category === 'festival') s.name = v.festival.trim() || name
    if (v.category === 'collective') s.group = v.sangha.trim()
    else if (old) delete s.group
  } else if (!old) {
    s.quiet = false
  }

  set(s, 'purpose', v.purpose.trim() || undefined)
  if (s.kind === 'daily' && s.purpose) s.kind = 'purpose'
  /* A sankalpa the person closed themselves stays closed; one that closed on its own total is re-worked out. */
  if (old?.completedOn && !old.autoDone) s.completedOn = old.completedOn
  else if (old?.autoDone) {
    delete s.completedOn
    delete s.autoDone
  }
  return { ok: true, sadhana: s }
}

function set<K extends keyof Sadhana>(s: Sadhana, key: K, value: Sadhana[K] | undefined): void {
  if (value === undefined) delete s[key]
  else s[key] = value as Sadhana[K]
}
