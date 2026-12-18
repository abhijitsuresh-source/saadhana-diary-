import { describe, expect, it } from 'vitest'
import { frequencyText, isDue, nthOccurrence, onFrequency } from '../schedule'
import type { Frequency, Sadhana } from '../types'
import { buildSadhana } from '../../entry/build'
import { checkPasscode, makeLock } from '../../auth/lock'

const base = (extra: Partial<Sadhana> = {}): Sadhana => ({ id: 's', name: 'Japa', kind: 'sankalpa', startDate: '2026-12-17', practices: [], ...extra })
const THU: Frequency = { type: 'weekdays', days: [4] }

describe('frequency', () => {
  it('only falls due on the chosen weekday', () => {
    const s = base({ frequency: THU })
    expect(isDue(s, '2026-12-17', undefined)).toBe(true) // a Thursday
    expect(isDue(s, '2026-12-18', undefined)).toBe(false)
    expect(isDue(s, '2026-12-24', undefined)).toBe(true)
    expect(frequencyText(THU)).toBe('Every Thursday')
  })
  it('counts every N days from the start', () => {
    const f: Frequency = { type: 'interval', every: 3 }
    expect([0, 1, 3, 6].map((n) => onFrequency(f, '2026-12-01', `2026-12-0${n + 1}`))).toEqual([true, false, true, true])
  })
  it('16 Thursdays ends on the 16th Thursday', () => {
    expect(nthOccurrence(THU, '2026-12-17', 16)).toBe('2027-04-01')
  })
  it('builds a weekly vow that stops after 16 sittings', () => {
    const r = buildSadhana(
      { kind: 'sankalpa', category: 'personal', name: 'Hanuman Chalisa', note: '', purpose: '', sitting: 'morning', time: '06:00', target: 108, unit: 'count', startDate: '2026-12-17', endDate: '', quiet: true, tithis: [], frequency: THU, occurrences: 16, totalTarget: 0, festival: '', sangha: '' },
      undefined,
      '2026-12-17',
      () => 'id',
    )
    expect(r.ok && r.sadhana.endDate).toBe('2027-04-01')
    expect(r.ok && r.sadhana.frequency).toEqual({ type: 'weekdays', days: [4] })
  })
})

describe('lock', () => {
  it('accepts only the right passcode', async () => {
    const l = await makeLock('om namah', 5)
    expect(await checkPasscode('om namah', l)).toBe(true)
    expect(await checkPasscode('om namaha', l)).toBe(false)
  })
})
