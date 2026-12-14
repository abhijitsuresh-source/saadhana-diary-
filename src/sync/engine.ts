import type { Diary } from '../domain/types'
import { applyChunk, chunk, diff } from './diff'
import { emptyRows, fromPull, toRows } from './rows'
import type { PullPayload, Rows } from './rows'

/* ------------------------------------------------------------ talking to the server */
export interface RpcError {
  message?: string
  code?: string
  status?: number
}
export interface RpcResult {
  data: unknown
  error: RpcError | null
  status?: number
}
export type Rpc = (name: string, args: unknown) => Promise<RpcResult>

export type ErrorKind = 'auth' | 'network' | 'transient' | 'rejected'
export type SyncState = 'saving' | 'saved' | 'offline' | 'signedout' | 'error'

/** Decide what a failed request means: sign in again, retry later, or give up. */
export function classify(res: RpcResult | null | undefined): ErrorKind | null {
  const err = res?.error
  if (!err) return null
  const status = res.status || err.status || 0
  const msg = String(err.message ?? '')
  if (err.code === 'SD_NO_TOKEN' || /SD_NO_TOKEN/.test(msg)) return 'auth'
  if (!status || /failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(msg)) return 'network'
  if (status === 401 || err.code === 'PGRST301' || err.code === '28000' || /jwt/i.test(msg)) return 'auth'
  if (status >= 500 || status === 429 || status === 408) return 'transient'
  return 'rejected'
}

export class PullError extends Error {
  kind: ErrorKind | null
  code?: string
  noToken: boolean
  constructor(res: RpcResult, kind: ErrorKind | null) {
    super(res.error?.message || 'Could not load your diary')
    this.kind = kind
    this.code = res.error?.code
    this.noToken = /SD_NO_TOKEN/.test(String(res.error?.message))
  }
}

/* ------------------------------------------------------------ the engine */
/** What is kept on the device between visits. */
export interface PersistedState {
  data: Diary
  snapshot?: Rows
  dirty?: boolean
  at?: number
}

type Timer = ReturnType<typeof setTimeout>
export interface EngineOptions {
  rpc: Rpc
  storage: { read: () => PersistedState | null; write: (v: PersistedState) => void }
  status?: (state: SyncState, err?: RpcError | null) => void
  refreshAuth?: () => Promise<boolean>
  debounceMs?: number
  setTimeout?: (fn: () => void, ms: number) => Timer
  clearTimeout?: (t: Timer) => void
}

export interface Engine {
  restore(saved: PersistedState): boolean
  pull(): Promise<Diary>
  fetch(): Promise<Diary>
  peek(): Promise<Diary>
  adopt(blob: Diary): Diary
  changed(blob: Diary): void
  flush(): Promise<boolean>
  retryNow(): Promise<boolean>
  stop(): void
  readonly data: Diary | null
  readonly dirty: boolean
  readonly snapshot: Rows
  readonly lastError: RpcError | null
}

/**
 * Keeps one diary in step with the database: remembers what the server last confirmed (the snapshot),
 * and sends only what changed since, in small requests, retrying when offline.
 */
export function createEngine(opts: EngineOptions): Engine {
  const { rpc, storage } = opts
  const status = opts.status ?? (() => {})
  const setT = opts.setTimeout ?? setTimeout
  const clearT = opts.clearTimeout ?? clearTimeout
  const debounce = opts.debounceMs ?? 500
  const refreshAuth = opts.refreshAuth ?? (async () => false)

  let data: Diary | null = null
  let snapshot: Rows = emptyRows()
  let dirty = false
  let inflight: Promise<boolean> | null = null
  let timer: Timer | null = null
  let retry: Timer | null = null
  let failures = 0
  let stopped = false
  let lastError: RpcError | null = null

  const persist = () => {
    try {
      if (data) storage.write({ data, snapshot, dirty, at: Date.now() })
    } catch {
      /* storage full or disabled */
    }
  }

  async function flushOnce(): Promise<boolean> {
    for (;;) {
      const d = diff(snapshot, toRows(data))
      if (d.empty) {
        dirty = false
        failures = 0
        lastError = null
        persist()
        status('saved')
        return true
      }
      status('saving')
      for (const c of chunk(d.payload)) {
        let res = await rpc('sync_apply', { p: c })
        let kind = classify(res)
        if (kind === 'auth' && (await refreshAuth())) {
          res = await rpc('sync_apply', { p: c })
          kind = classify(res)
        }
        if (kind) {
          failures++
          lastError = res.error
          if (kind === 'auth') {
            status('signedout', res.error)
            return false
          }
          if (kind === 'rejected') {
            status('error', res.error)
            return false
          }
          status('offline', res.error)
          const wait = Math.min(60000, 1000 * Math.pow(2, Math.min(failures, 6)))
          if (retry) clearT(retry)
          retry = setT(() => {
            retry = null
            void flush()
          }, wait)
          return false
        }
        snapshot = applyChunk(snapshot, c)
        persist()
      }
    }
  }

  function flush(): Promise<boolean> {
    if (stopped || !data) return Promise.resolve(false)
    if (inflight) return inflight
    if (timer) {
      clearT(timer)
      timer = null
    }
    if (retry) {
      clearT(retry)
      retry = null
    }
    inflight = flushOnce().finally(() => {
      inflight = null
    })
    return inflight
  }

  async function fetchFresh(retried = false): Promise<Diary> {
    const res = await rpc('sync_pull', {})
    const kind = classify(res)
    if (kind === 'auth' && !retried && (await refreshAuth())) return fetchFresh(true) // once only
    if (res.error) throw new PullError(res, kind)
    return fromPull(res.data as Partial<PullPayload> | null)
  }

  return {
    /** Start from state restored from this device's cache. */
    restore(saved) {
      data = saved.data
      snapshot = saved.snapshot ?? emptyRows()
      dirty = !!saved.dirty
      persist()
      return dirty
    },
    /** Replace everything with what the server has. */
    async pull() {
      const blob = await fetchFresh()
      data = blob
      snapshot = toRows(blob)
      dirty = false
      persist()
      return blob
    },
    /** Read the server's copy without changing anything here. */
    fetch: () => fetchFresh(),
    async peek() {
      const res = await rpc('sync_pull', {})
      if (res.error) throw new Error(res.error.message || 'Could not reach the server')
      return fromPull(res.data as Partial<PullPayload> | null)
    },
    /** Make a freshly read server copy the current state. */
    adopt(blob) {
      data = blob
      snapshot = toRows(blob)
      dirty = false
      persist()
      return blob
    },
    /** Called after every change to the diary. */
    changed(blob) {
      data = blob
      dirty = true
      persist()
      status('saving')
      if (timer) clearT(timer)
      timer = setT(() => void flush(), debounce)
    },
    flush,
    retryNow() {
      failures = 0
      return flush()
    },
    stop() {
      stopped = true
      if (timer) clearT(timer)
      if (retry) clearT(retry)
    },
    get data() {
      return data
    },
    get dirty() {
      return dirty
    },
    get snapshot() {
      return snapshot
    },
    get lastError() {
      return lastError
    },
  }
}
