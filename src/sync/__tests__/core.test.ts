import { describe, expect, it } from 'vitest'
import type { Diary } from '../../domain/types'
import { applyChunk, chunk, diff, emptyRows, fromPull, isEmpty, mergeLegacy, stable, toRows, toRowsWithReport } from '..'
import { blob, pullFromRows } from './fixtures'

const canon = (b: Diary) => fromPull(pullFromRows(toRows(b)))
const sameRows = (a: Diary, b: Diary) => expect(stable(toRows(a))).toBe(stable(toRows(b)))
const sadhana = (d: Diary, pred: (s: Diary['sadhanas'][number]) => boolean) => {
  const s = d.sadhanas.find(pred)
  if (!s) throw new Error('sadhana not found')
  return s
}

describe('diary <-> rows', () => {
  it('round trip keeps every field the app uses', () => {
    const b = blob()
    const back = canon(b)
    expect(back.since).toBe('2026-11-27')
    expect(back.profile.name).toBe('Abhijit')
    expect(back.profile.malaSize).toBe(108) // numeric string becomes a number, same meaning
    expect(back.sadhanas).toHaveLength(6)
    expect(back.sadhanas.map((s) => s.id)).toEqual(b.sadhanas.map((s) => s.id).sort())
    const t = sadhana(back, (s) => s.kind === 'tithi')
    expect(t.tithis).toEqual([10, 25])
    expect(t.completedOn).toBe('2026-12-01')
    expect(t.closing).toBe('Purnahuti done')
    expect(t.futureField).toEqual({ keep: 'me' }) // unknown fields survive in `extra`
    expect(t.practices[0]?.extraThing).toBe(7)
    const daily = sadhana(back, (s) => s.kind === 'daily')
    expect(daily.practices.map((p) => p.name)).toEqual(['Hanuman Chalisa', 'Om Namah Shivaya japa']) // order kept
    expect(sadhana(back, (s) => s.kind === 'collective').group).toBe('Devi Sangha')
    expect(sadhana(back, (s) => s.kind === 'purpose').totalTarget).toBe(10800)
    expect(back.logs['2026-12-09']?.lq1aaaaa100005?.note).toBe('extra field kept')
    expect(back.logs['2026-12-09']?.lq1aaaaa100003).toEqual({ status: 'skipped', count: 0, time: '' })
    expect(back.entries[1]?.count).toBeUndefined() // no count stays "no count"
    expect(back.times).toEqual({ '2026-12-09': { morning: '06:45', evening: '18:40' } })
  })

  it('orphan logs are dropped and reported, not sent', () => {
    const { rows, skipped } = toRowsWithReport(blob())
    expect(Object.keys(rows.logs)).toHaveLength(5)
    expect(Object.keys(rows.logs).some((k) => k.includes('ghost'))).toBe(false)
    expect(skipped).toBe(1)
  })

  it('conversion is stable: converting twice changes nothing', () => {
    const once = canon(blob())
    sameRows(once, canon(once))
  })

  it('out of range or malformed values are cleaned, never sent raw', () => {
    const b = blob()
    b.profile.age = '999'
    b.profile.malaSize = '0'
    b.profile.bgTransparency = '150'
    sadhana(b, (s) => s.id === 'lq1aaaaa000001').endDate = '2026-01-01' // before start: dropped
    b.sadhanas.push({ id: 'bad', name: 'No date', kind: 'daily', practices: [] } as unknown as Diary['sadhanas'][number])
    b.entries.push({ id: 'bad2', date: 'tomorrow', note: 'x' })
    const { rows: r, skipped } = toRowsWithReport(b)
    expect(r.profile?.age).toBeNull()
    expect(r.profile?.mala_size).toBeNull()
    expect(r.profile?.bg_transparency).toBeNull()
    expect(r.sadhanas.lq1aaaaa000001?.end_date).toBeNull()
    expect(r.sadhanas.bad).toBeUndefined()
    expect(r.entries.bad2).toBeUndefined()
    expect(skipped).toBeGreaterThanOrEqual(3)
  })

  it('the saved background path does not depend on the picture having loaded', () => {
    const b = blob()
    expect(toRows(b).profile?.bg_path).toBeNull()
    b.profile.bgPath = 'u/bg-1.jpg'
    expect(toRows(b).profile?.bg_path).toBe('u/bg-1.jpg') // picture not signed yet (or offline): the path must still be kept
    b.profile.bgImage = 'https://signed.example/x'
    expect(toRows(b).profile?.bg_path).toBe('u/bg-1.jpg')
    delete b.profile.bgPath
    expect(toRows(b).profile?.bg_path).toBeNull()
  })
})

describe('diff and chunking', () => {
  it('sends only what changed', () => {
    const b = blob()
    const base = toRows(b)
    expect(diff(base, toRows(b)).empty).toBe(true)

    b.logs['2026-12-10'] = { lq1aaaaa100001: { status: 'done', count: 108, time: '06:01' } }
    let d = diff(base, toRows(b))
    expect(d.count).toBe(1)
    expect(d.payload.up.logs).toHaveLength(1)
    expect(d.payload.up.logs[0]?.log_date).toBe('2026-12-10')

    const b2 = blob()
    delete b2.logs['2026-12-09']?.lq1aaaaa100002
    d = diff(base, toRows(b2))
    expect(d.payload.del.logs).toEqual([{ log_date: '2026-12-09', practice_id: 'lq1aaaaa100002' }])
    expect(d.count).toBe(1)

    const b3 = blob()
    b3.sadhanas = b3.sadhanas.filter((s) => s.id !== 'lq1aaaaa000004')
    d = diff(base, toRows(b3))
    expect(d.payload.del.sadhanas).toEqual([{ id: 'lq1aaaaa000004' }])
    expect(d.payload.del.practices).toHaveLength(2)

    const b4 = blob()
    b4.profile.name = 'Changed'
    d = diff(base, toRows(b4))
    expect(d.count).toBe(1)
    expect(d.payload.profile?.name).toBe('Changed')
  })

  it('applyChunk reproduces the target state, including cascades', () => {
    const b = blob()
    let snap = emptyRows()
    for (const c of chunk(diff(snap, toRows(b)).payload)) snap = applyChunk(snap, c)
    expect(stable(snap.logs)).toBe(stable(toRows(b).logs))
    const b2 = blob()
    b2.sadhanas = b2.sadhanas.filter((s) => s.id !== 'lq1aaaaa000001')
    for (const c of chunk(diff(snap, toRows(b2)).payload)) snap = applyChunk(snap, c)
    expect(snap.practices.lq1aaaaa100001).toBeUndefined()
    expect(snap.logs['2026-12-08|lq1aaaaa100001']).toBeUndefined() // its logs went with it
    expect(diff(snap, toRows(b2)).empty).toBe(true)
  })

  it('large payloads are split into several requests', () => {
    const b = blob()
    for (let i = 0; i < 4000; i++) {
      const d = new Date(Date.UTC(2020, 0, 1) + i * 86400000).toISOString().slice(0, 10)
      const day = (b.logs[d] ??= {})
      day.lq1aaaaa100001 = { status: 'done', count: 108, time: '' }
    }
    const chunks = chunk(diff(emptyRows(), toRows(b)).payload, 1500)
    expect(chunks.length).toBeGreaterThanOrEqual(4)
    expect(chunks[0]?.up.logs).toHaveLength(0) // parents travel first
    expect(chunks.slice(1).every((c) => c.up.logs.length <= 1500)).toBe(true)
  })
})

describe('merging an older local diary', () => {
  it('merges into an account without overwriting anything', () => {
    const server = canon(blob())
    const legacy = blob()
    legacy.sadhanas.push({
      id: 'lq9only',
      name: 'Only on this device',
      kind: 'daily',
      startDate: '2026-12-01',
      practices: [{ id: 'lq9onlyp', name: 'Mala', target: 108, unit: 'mala', sitting: 'morning', time: '' }],
    })
    legacy.logs['2026-12-02'] = { lq9onlyp: { status: 'done', count: 108, time: '' } }
    legacy.logs['2026-12-09']!.lq1aaaaa100001 = { status: 'done', count: 1, time: '' } // conflict: server wins
    legacy.entries.push({ id: 'lq9entry', date: '2026-12-03', mantra: 'Om', count: 10, note: '' })
    legacy.profile.name = 'Different'
    legacy.profile.age = '40'
    legacy.since = '2026-10-23'
    const { data, added } = mergeLegacy(server, legacy)
    expect(added).toBe(3)
    expect(data.sadhanas.some((s) => s.id === 'lq9only')).toBe(true)
    expect(data.logs['2026-12-09']?.lq1aaaaa100001?.count).toBe(108)
    expect(data.profile.name).toBe('Abhijit')
    expect(data.since).toBe('2026-10-23')
    expect(mergeLegacy(data, legacy).added).toBe(0) // running it again adds nothing
  })

  it('isEmpty', () => {
    expect(isEmpty({ sadhanas: [], logs: {}, entries: [] })).toBe(true)
    expect(isEmpty(blob())).toBe(false)
  })
})
