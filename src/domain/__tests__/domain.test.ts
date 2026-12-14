import { beforeAll, describe, expect, it } from 'vitest'
import { addDays, between, clock, hhmm12, longDate, shiftMonth } from '../dates'
import { conversionHint, formatCount, fromCounts, toCounts } from '../format'
import { loadPanchang, dayInfo, nishita } from '../panchang'
import { coordsFor, knowsPlace } from '../places'
import { doneOn, dueDays, isDue, isFinished, isMissed, nextDue, reconcile, totalDone } from '../schedule'
import type { Diary, Sadhana } from '../types'

const base = (): Diary => ({
  profile: { location: 'Thiruvananthapuram', malaSize: '108' },
  since: undefined,
  sadhanas: [],
  logs: {},
  entries: [],
  times: {},
})
const sadhana = (o: Partial<Sadhana> = {}): Sadhana => ({
  id: 's1',
  name: 'Gayatri',
  kind: 'sankalpa',
  startDate: '2026-12-01',
  quiet: false,
  practices: [{ id: 'p1', name: 'Gayatri japa', target: 108, unit: 'mala', sitting: 'morning', time: '06:00' }],
  ...o,
})

beforeAll(async () => {
  await loadPanchang()
})

describe('dates (Indian time)', () => {
  it('adds and measures days across month ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(between('2026-12-01', '2026-12-10')).toBe(9)
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
  })
  it('formats like the original site', () => {
    expect(longDate('2026-12-10')).toBe('Thursday, 10 December 2026')
    expect(hhmm12('18:05')).toBe('6:05 PM')
    expect(hhmm12('00:30')).toBe('12:30 AM')
    expect(hhmm12('')).toBe('')
    expect(clock(new Date('2026-12-13T00:57:12.627Z'))).toBe('6:27 AM')
    expect(clock(null)).toBe('')
  })
})

describe('counts and malas', () => {
  it('converts between what is typed and what is stored', () => {
    expect(toCounts('1000', 'mala', 108)).toBe(108000)
    expect(toCounts('0.5', 'mala', 108)).toBe(54)
    expect(toCounts('108', 'count', 108)).toBe(108)
    expect(toCounts('abc', 'mala', 108)).toBe(0)
    expect(fromCounts(108000, 'mala', 108)).toBe(1000)
    expect(fromCounts(0, 'mala', 108)).toBe('')
    expect(conversionHint(108000, 'mala', 108)).toBe('= 108000 counts (1 mala = 108)')
    expect(conversionHint(216, 'count', 108)).toBe('= 2 malas')
  })
  it('reads counts as malas when the practice is in malas', () => {
    expect(formatCount(108, 'mala', { malaSize: 108 })).toBe('1 mala')
    expect(formatCount(162, 'mala', { malaSize: 108 }, true)).toBe('1.5 malas (162)')
    expect(formatCount(162, 'mala', { malaSize: 108, display: 'mala-only' }, true)).toBe('1.5 malas')
    expect(formatCount(7, 'count', {}, true)).toBe('7')
  })
})

describe('places', () => {
  it('finds known cities and saved places, and falls back to New Delhi', () => {
    expect(coordsFor('Kochi, Kerala')).toEqual([9.9312, 76.2673])
    expect(coordsFor('Somewhere (11.50, 77.25)')).toEqual([11.5, 77.25])
    expect(coordsFor('Nowhere')).toEqual([28.6139, 77.209])
    expect(knowsPlace('')).toBe(true)
    expect(knowsPlace('Pune')).toBe(true)
    expect(knowsPlace('Atlantis')).toBe(false)
  })
})

describe('panchang', () => {
  it('matches the values the original site produced', () => {
    const p = dayInfo('2026-12-13', 'Thiruvananthapuram')
    expect(p.tithi).toBe(3)
    expect(p.masa).toBe('Margashirsha')
    expect(p.paksha).toBe('Shukla')
    expect(p.sunrise?.toISOString()).toBe('2026-12-13T00:57:12.627Z')
    expect(p.sunset?.toISOString()).toBe('2026-12-13T12:35:24.067Z')
    expect(p.tithiEnds?.toISOString()).toBe('2026-12-13T11:18:00.397Z')
  })
  it('finds the middle of the night between sunset and the next sunrise', () => {
    const n = nishita('2026-12-13', '2026-12-14', 'Thiruvananthapuram')!
    expect(n.end.getTime() - n.start.getTime()).toBe(48 * 60000)
  })
})

describe('scheduling', () => {
  it('respects start, end and completion dates', () => {
    const s = sadhana({ endDate: '2026-12-10' })
    const loc = 'Thiruvananthapuram'
    expect(isDue(s, '2026-11-30', loc)).toBe(false)
    expect(isDue(s, '2026-12-05', loc)).toBe(true)
    expect(isDue(s, '2026-12-11', loc)).toBe(false)
    expect(isDue({ ...s, completedOn: '2026-12-04' }, '2026-12-05', loc)).toBe(false)
  })
  it('puts tithi sadhanas on their tithis (and a skipped short tithi on the day it begins)', () => {
    const loc = 'Thiruvananthapuram'
    const s = sadhana({ tithis: [3], startDate: '2026-12-01' })
    expect(isDue(s, '2026-12-13', loc)).toBe(true)
    expect(isDue(s, '2026-12-14', loc)).toBe(false)
  })
  it('lists due days and the next one', () => {
    const s = sadhana({ endDate: '2026-12-05' })
    expect(dueDays(s, 'Kochi', '2026-12-31')).toHaveLength(5)
    expect(nextDue(s, '2026-12-01', 'Kochi')).toBe('2026-12-02')
    expect(nextDue(s, '2026-12-05', 'Kochi')).toBeNull()
  })
  it('knows when a sadhana is finished', () => {
    expect(isFinished(sadhana({ endDate: '2026-12-01' }), '2026-12-02')).toBe(true)
    expect(isFinished(sadhana({ endDate: '2026-12-02' }), '2026-12-02')).toBe(false)
    expect(isFinished(sadhana({ completedOn: '2026-12-02' }), '2026-12-01')).toBe(true)
  })
  it('counts only practices marked done', () => {
    const d = base()
    const s = sadhana()
    d.sadhanas.push(s)
    d.logs['2026-12-02'] = { p1: { status: 'done', count: 108, time: '' } }
    d.logs['2026-12-03'] = { p1: { status: 'skipped', count: 50, time: '' } }
    expect(totalDone(s, d)).toBe(108)
    expect(doneOn(d, s, '2026-12-02')).toBe(true)
    expect(doneOn(d, s, '2026-12-03')).toBe(false)
  })
  it('closes a count-based sankalpa when its total is reached, and reopens it if a count is reduced', () => {
    const d = base()
    d.sadhanas.push(sadhana({ totalTarget: 200 }))
    d.logs['2026-12-02'] = { p1: { status: 'done', count: 108, time: '' } }
    reconcile(d, '2026-12-02')
    expect(d.sadhanas[0]?.completedOn).toBeUndefined()
    expect(d.since).toBe('2026-12-02')
    d.logs['2026-12-03'] = { p1: { status: 'done', count: 108, time: '' } }
    reconcile(d, '2026-12-03')
    expect(d.sadhanas[0]).toMatchObject({ completedOn: '2026-12-03', autoDone: true })
    d.logs['2026-12-03']!.p1!.count = 10
    reconcile(d, '2026-12-04')
    expect(d.sadhanas[0]?.completedOn).toBeUndefined()
    expect(d.sadhanas[0]?.autoDone).toBeUndefined()
  })
  it('does not reopen a sankalpa the person closed themselves', () => {
    const d = base()
    d.sadhanas.push(sadhana({ totalTarget: 200, completedOn: '2026-12-02' }))
    reconcile(d, '2026-12-05')
    expect(d.sadhanas[0]?.completedOn).toBe('2026-12-02')
  })
  it('marks a past day missed only for sadhanas that count misses', () => {
    const d = base()
    d.sadhanas.push(
      sadhana(),
      sadhana({ id: 's2', quiet: true, practices: [{ id: 'p2', name: 'x', target: 1, unit: 'count', sitting: 'morning', time: '' }] }),
    )
    expect(isMissed(d, '2026-12-05', '2026-12-10')).toBe(true)
    d.logs['2026-12-05'] = { p1: { status: 'done', count: 108, time: '' } }
    expect(isMissed(d, '2026-12-05', '2026-12-10')).toBe(false) // the quiet one never counts as missed
    expect(isMissed(d, '2026-12-10', '2026-12-10')).toBe(false) // today is not missed yet
  })
})
