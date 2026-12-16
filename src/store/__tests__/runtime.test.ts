import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Diary } from '../../domain/types'
import { fromPull, toRows } from '../../sync'
import type { Rpc, RpcResult } from '../../sync'
import { blob, pullFromRows } from '../../sync/__tests__/fixtures'
import { DiaryRuntime, KEYS } from '../runtime'
import type { Backgrounds, KeyValueStore } from '../runtime'

const memoryStore = (): KeyValueStore & { data: Map<string, string> } => {
  const data = new Map<string, string>()
  return { data, get: (k) => data.get(k) ?? null, set: (k, v) => void data.set(k, v), remove: (k) => void data.delete(k) }
}

/** A tiny stand-in for the database: serves a diary and records what is saved. */
function fakeServer(initial: Diary, delayMs = 0) {
  const server = { diary: initial, applied: [] as unknown[], pulls: 0, noToken: false }
  const rpc: Rpc = async (name, args): Promise<RpcResult> => {
    if (name === 'sync_pull') {
      server.pulls++
      if (delayMs) await new Promise((r) => setTimeout(r, delayMs))
      if (server.noToken) return { data: null, error: { message: 'SD_NO_TOKEN: nope' }, status: 401 }
      return { data: pullFromRows(toRows(server.diary)), error: null, status: 200 }
    }
    server.applied.push(args)
    return { data: null, error: null, status: 200 }
  }
  return { server, rpc }
}

const deps = (over: Partial<ConstructorParameters<typeof DiaryRuntime>[0]> = {}) => ({
  userId: 'u1',
  store: memoryStore(),
  isOnline: () => true,
  today: () => '2026-12-12',
  ...over,
})

const canon = (d: Diary): Diary => fromPull(pullFromRows(toRows(d)))

describe('DiaryRuntime', () => {
  let diary: Diary
  beforeEach(() => {
    diary = canon(blob())
  })

  it('first visit waits for the account, then is ready', async () => {
    const { rpc, server } = fakeServer(diary)
    const rt = new DiaryRuntime(deps({ rpc }))
    expect(rt.getState().phase).toBe('booting')
    await rt.boot()
    expect(rt.getState().phase).toBe('ready')
    expect(rt.getState().diary.profile.name).toBe('Abhijit')
    expect(server.pulls).toBe(1)
  })

  it('returning visit shows this device’s copy before the account answers', async () => {
    const store = memoryStore()
    const first = fakeServer(diary)
    await new DiaryRuntime(deps({ rpc: first.rpc, store })).boot() // fills the device copy

    const slow = fakeServer(diary, 200)
    const rt = new DiaryRuntime(deps({ rpc: slow.rpc, store }))
    const t0 = Date.now()
    await rt.boot()
    expect(Date.now() - t0).toBeLessThan(150) // did not wait for the 200ms server
    expect(rt.getState().phase).toBe('ready')
    expect(rt.getState().diary.sadhanas).toHaveLength(6)
    expect(rt.getState().offer).toBeNull()
  })

  it('offers newer data from another device, and applies it on request', async () => {
    const store = memoryStore()
    const a = fakeServer(diary)
    await new DiaryRuntime(deps({ rpc: a.rpc, store })).boot()

    const newer = canon(blob())
    newer.profile.name = 'Changed elsewhere'
    const b = fakeServer(newer)
    const rt = new DiaryRuntime(deps({ rpc: b.rpc, store }))
    await rt.boot()
    await vi.waitFor(() => expect(rt.getState().offer).not.toBeNull())
    expect(rt.getState().diary.profile.name).toBe('Abhijit') // nothing swapped under the person
    rt.applyOffer()
    expect(rt.getState().diary.profile.name).toBe('Changed elsewhere')
    expect(rt.getState().offer).toBeNull()
    // the device copy now matches, so the next visit offers nothing
    const c = new DiaryRuntime(deps({ rpc: b.rpc, store }))
    await c.boot()
    await new Promise((r) => setTimeout(r, 20))
    expect(c.getState().offer).toBeNull()
  })

  it('saves only what changed, and closes a count-based sankalpa that reaches its total', async () => {
    const { rpc, server } = fakeServer(diary)
    const rt = new DiaryRuntime(deps({ rpc }))
    await rt.boot()
    rt.update((d) => {
      d.logs['2026-12-12'] = { lq1aaaaa100002: { status: 'done', count: 10746, time: '' } }
    })
    await rt.flush()
    const sent = server.applied.flatMap((a) => (a as { p: { up: { logs: unknown[] } } }).p.up.logs)
    expect(sent).toHaveLength(1)
    const s = rt.getState().diary.sadhanas.find((x) => x.id === 'lq1aaaaa000002')!
    expect(s.completedOn).toBe('2026-12-12') // 54 + 10746 = 10800 target reached
    expect(s.autoDone).toBe(true)
  })

  it('does not copy the diary when an update changes nothing', async () => {
    const { rpc } = fakeServer(diary)
    const rt = new DiaryRuntime(deps({ rpc }))
    await rt.boot()
    const before = rt.getState().diary
    rt.update(() => {})
    expect(rt.getState().diary).toBe(before)
  })

  it('asks to sign in again when the login token is refused on a first visit', async () => {
    const { rpc, server } = fakeServer(diary)
    server.noToken = true
    const reauth = vi.fn(async () => {})
    const rt = new DiaryRuntime(deps({ rpc, reauth }))
    await rt.boot()
    expect(reauth).toHaveBeenCalledOnce()
    expect(rt.getState().phase).toBe('booting') // stays blank while we leave for sign-in
  })

  it('reports a clear failure when offline with nothing saved', async () => {
    const rpc: Rpc = async () => ({ data: null, error: { message: 'Failed to fetch' }, status: 0 })
    const rt = new DiaryRuntime(deps({ rpc, isOnline: () => false }))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await rt.boot()
    expect(rt.getState().phase).toBe('failed')
    expect(rt.getState().failure?.message).toMatch(/offline/i)
  })

  it('merges an older diary from this browser only when asked, and only once', async () => {
    const store = memoryStore()
    const old = canon(blob())
    old.sadhanas = []
    old.logs = {}
    old.entries = [{ id: 'old1', date: '2026-12-01', mantra: 'Om', count: 5, note: '' }]
    store.set(KEYS.legacy, JSON.stringify(old))
    const { rpc } = fakeServer(diary)
    const rt = new DiaryRuntime(deps({ rpc, store }))
    await rt.boot()
    expect(rt.getState().legacy).toEqual({ empty: false })
    await rt.resolveLegacy(true)
    expect(rt.getState().diary.entries.some((e) => e.id === 'old1')).toBe(true)
    expect(rt.getState().legacy).toBeNull()
    const again = new DiaryRuntime(deps({ rpc, store }))
    await again.boot()
    expect(again.getState().legacy).toBeNull()
  })

  it('works without accounts: the diary stays in this browser', async () => {
    const store = memoryStore()
    const rt = new DiaryRuntime(deps({ userId: 'local', store }))
    await rt.boot()
    expect(rt.getState().phase).toBe('ready')
    rt.update((d) => {
      d.entries.push({ id: 'e1', date: '2026-12-12', note: 'hi' })
    })
    expect(JSON.parse(store.get(KEYS.legacy)!).entries).toHaveLength(1)
    const again = new DiaryRuntime(deps({ userId: 'local', store }))
    await again.boot()
    expect(again.getState().diary.entries).toHaveLength(1)
  })
})

describe('background artwork', () => {
  const withBg = (): Diary => {
    const d = canon(blob())
    d.profile.bgPath = 'u1/bg-abc.jpg'
    return d
  }
  const sentProfiles = (applied: unknown[]) =>
    applied.map((a) => (a as { p: { profile?: { bg_path: string | null } } }).p.profile).filter(Boolean)
  const fakeBackgrounds = (over: Partial<Backgrounds> = {}): Backgrounds & { removed: string[] } => {
    const removed: string[] = []
    return {
      removed,
      sign: async () => 'https://signed.example/x',
      upload: async () => 'u1/new.jpg',
      remove: async (p) => void removed.push(p),
      ...over,
    }
  }

  it('an edit made before the picture has loaded does not erase the saved background', async () => {
    const { rpc, server } = fakeServer(withBg())
    let release!: (v: string) => void
    const bg = fakeBackgrounds({
      sign: () =>
        new Promise<string>((r) => {
          release = r
        }),
    })
    const rt = new DiaryRuntime(deps({ rpc, backgrounds: bg }))
    await rt.boot()
    rt.update((d) => {
      d.logs['2026-12-12'] = { lq1aaaaa100001: { status: 'done', count: 108, time: '' } }
    })
    await rt.flush()
    release('https://signed.example/x')
    await rt.flush()
    expect(sentProfiles(server.applied).every((p) => p?.bg_path === 'u1/bg-abc.jpg')).toBe(true)
    expect(rt.getState().diary.profile.bgPath).toBe('u1/bg-abc.jpg')
    expect(bg.removed).toEqual([])
  })

  it('an edit made while offline (picture could not be fetched) keeps the background too', async () => {
    const { rpc, server } = fakeServer(withBg())
    const bg = fakeBackgrounds({
      sign: async () => {
        throw new Error('offline')
      },
    })
    const rt = new DiaryRuntime(deps({ rpc, backgrounds: bg }))
    await rt.boot()
    rt.update((d) => {
      d.entries.push({ id: 'e9', date: '2026-12-12', note: 'x' })
    })
    await rt.flush()
    expect(sentProfiles(server.applied).every((p) => p?.bg_path === 'u1/bg-abc.jpg')).toBe(true)
    expect(bg.removed).toEqual([])
  })

  it('clearing the picture on purpose removes it from the account', async () => {
    const { rpc, server } = fakeServer(withBg())
    const bg = fakeBackgrounds()
    const rt = new DiaryRuntime(deps({ rpc, backgrounds: bg }))
    await rt.boot()
    await vi.waitFor(() => expect(rt.getState().diary.profile.bgImage).toBe('https://signed.example/x'))
    rt.update((d) => {
      d.profile.bgImage = ''
    })
    await vi.waitFor(() => expect(bg.removed).toEqual(['u1/bg-abc.jpg']))
    expect(rt.getState().diary.profile.bgPath).toBeUndefined()
    expect(sentProfiles(server.applied).at(-1)?.bg_path).toBeNull()
  })

  it('uploading a new picture saves its path and removes the old file', async () => {
    const { rpc } = fakeServer(withBg())
    const bg = fakeBackgrounds()
    const rt = new DiaryRuntime(deps({ rpc, backgrounds: bg }))
    await rt.boot()
    rt.update((d) => {
      d.profile.bgImage = 'data:image/jpeg;base64,AAAA'
    })
    await vi.waitFor(() => expect(rt.getState().diary.profile.bgPath).toBe('u1/new.jpg'))
    await vi.waitFor(() => expect(bg.removed).toEqual(['u1/bg-abc.jpg']))
  })
})

describe('checking against the account', () => {
  it('ignores an answer from the account that a newer local save has already overtaken', async () => {
    const store = memoryStore()
    const first = fakeServer(canon(blob()))
    await new DiaryRuntime(deps({ rpc: first.rpc, store })).boot() // device copy now exists

    const old = fakeServer(canon(blob()), 150) // slow answer, with the OLD data
    const rt = new DiaryRuntime(deps({ rpc: old.rpc, store }))
    await rt.boot()
    rt.update((d) => {
      d.profile.name = 'Edited just now'
    })
    await rt.flush() // the save completes while the check is still waiting
    await new Promise((r) => setTimeout(r, 300))
    expect(rt.getState().offer).toBeNull() // no false "changes from another device"
    expect(rt.getState().diary.profile.name).toBe('Edited just now')
  })
})
