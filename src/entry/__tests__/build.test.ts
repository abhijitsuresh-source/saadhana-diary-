import { describe, expect, it } from 'vitest'
import type { Sadhana } from '../../domain/types'
import { buildSadhana, categoryOf } from '../build'
import type { SadhanaForm } from '../build'

const form = (o: Partial<SadhanaForm> = {}): SadhanaForm => ({
  kind: 'sadhana',
  category: 'personal',
  name: 'Gayatri japa',
  note: '',
  purpose: '',
  sitting: 'morning',
  time: '06:00',
  target: 108,
  unit: 'mala',
  startDate: '2026-12-12',
  endDate: '2027-01-20',
  quiet: true,
  tithis: [],
  totalTarget: 0,
  festival: '',
  sangha: '',
  ...o,
})
let n = 0
const id = () => 'id' + ++n
const build = (v: SadhanaForm, old?: Sadhana) => buildSadhana(v, old, '2026-12-12', id)
const ok = (r: ReturnType<typeof build>): Sadhana => {
  if (!r.ok) throw new Error(r.error)
  return r.sadhana
}

describe('buildSadhana', () => {
  it('creates a daily sadhana starting today, never missed', () => {
    const s = ok(build(form()))
    expect(s).toMatchObject({ name: 'Gayatri japa', kind: 'daily', startDate: '2026-12-12', quiet: false })
    expect(s.endDate).toBeUndefined()
    expect(s.practices[0]).toMatchObject({ name: 'Gayatri japa', target: 108, unit: 'mala', sitting: 'morning', time: '06:00' })
  })
  it('becomes purpose-specific when a purpose is given', () => {
    expect(ok(build(form({ purpose: ' health ' }))).kind).toBe('purpose')
    expect(ok(build(form({ purpose: ' health ' }))).purpose).toBe('health')
  })
  it('requires a practice and a target', () => {
    expect(build(form({ name: '  ' }))).toEqual({ ok: false, error: 'Add the practice and its target.' })
    expect(build(form({ target: 0 }))).toEqual({ ok: false, error: 'Add the practice and its target.' })
  })
  it('builds a personal sankalpa with dates and a total', () => {
    const s = ok(build(form({ kind: 'sankalpa', totalTarget: 108000, quiet: false })))
    expect(s).toMatchObject({ kind: 'sankalpa', startDate: '2026-12-12', endDate: '2027-01-20', totalTarget: 108000, quiet: false })
  })
  it('checks dates, and requires tithis for a tithi sankalpa', () => {
    expect(build(form({ kind: 'sankalpa', endDate: '2026-12-01' }))).toEqual({ ok: false, error: 'Check the start and end dates.' })
    expect(build(form({ kind: 'sankalpa', category: 'tithi' }))).toEqual({ ok: false, error: 'Choose at least one tithi.' })
    expect(ok(build(form({ kind: 'sankalpa', category: 'tithi', tithis: [10, 25], endDate: '' }))).tithis).toEqual([10, 25])
  })
  it('uses the festival name and the sangha', () => {
    expect(ok(build(form({ kind: 'sankalpa', category: 'festival', festival: 'Navaratri' }))).name).toBe('Navaratri')
    expect(ok(build(form({ kind: 'sankalpa', category: 'collective', sangha: 'Devi Sangha' }))).group).toBe('Devi Sangha')
  })
  it('keeps everything the form does not touch when editing, including unknown fields', () => {
    const old = ok(build(form({ kind: 'sankalpa', totalTarget: 500 })))
    old.futureField = { keep: 'me' }
    old.practices[0]!.extra1 = 7
    old.completedOn = '2026-12-20'
    old.practices.push({ id: 'p2', name: 'Second', target: 1, unit: 'count', sitting: 'night', time: '' })
    const s = ok(build(form({ kind: 'sankalpa', name: 'Renamed', totalTarget: 0, endDate: '' }), old))
    expect(s.id).toBe(old.id)
    expect(s.practices[0]!.id).toBe(old.practices[0]!.id)
    expect(s.practices[0]!.extra1).toBe(7)
    expect(s.practices).toHaveLength(2)
    expect(s.futureField).toEqual({ keep: 'me' })
    expect(s.completedOn).toBe('2026-12-20') // closed by the person: stays closed
    expect('totalTarget' in s).toBe(false) // cleared fields are removed, not left as undefined
    expect('endDate' in s).toBe(false)
  })
  it('re-works out a sankalpa that closed on its own total', () => {
    const old = ok(build(form({ kind: 'sankalpa', totalTarget: 500 })))
    old.completedOn = '2026-12-20'
    old.autoDone = true
    const s = ok(build(form({ kind: 'sankalpa', totalTarget: 900 }), old))
    expect(s.completedOn).toBeUndefined()
    expect(s.autoDone).toBeUndefined()
  })
  it('maps saved kinds to categories', () => {
    expect(categoryOf('sankalpa')).toBe('personal')
    expect(categoryOf('tithi')).toBe('tithi')
    expect(categoryOf('daily')).toBeNull()
  })
})
