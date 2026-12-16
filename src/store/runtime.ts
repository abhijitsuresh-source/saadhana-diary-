import { produce } from 'immer'
import type { Draft } from 'immer'
import { today as todayIST } from '../domain/dates'
import { reconcile } from '../domain/schedule'
import { emptyDiary } from '../domain/types'
import type { Diary } from '../domain/types'
import { createEngine, isEmpty, mergeLegacy, stable, toRows } from '../sync'
import type { Engine, PersistedState, PullError, Rpc, SyncState } from '../sync'

export type SyncStatus = 'idle' | SyncState

export interface Failure {
  message: string
  setup?: boolean
}

export interface RuntimeState {
  phase: 'booting' | 'ready' | 'failed'
  diary: Diary
  sync: SyncStatus
  /** A newer copy of the diary is on the account (made on another device). */
  offer: Diary | null
  /** An older diary saved in this browser, before accounts existed, waiting for a yes or no. */
  legacy: { empty: boolean } | null
  failure: Failure | null
}

export interface KeyValueStore {
  get(key: string): string | null
  set(key: string, value: string): void
  remove(key: string): void
}

/** Where the background artwork is kept (Supabase Storage). Cosmetic: failures never stop the diary loading. */
export interface Backgrounds {
  sign(path: string): Promise<string | null>
  upload(dataUrl: string, userId: string): Promise<string>
  remove(path: string): Promise<void>
}

export interface RuntimeDeps {
  userId: string
  userName?: string
  /** Absent in local mode: the diary then stays in this browser. */
  rpc?: Rpc
  refreshAuth?: () => Promise<boolean>
  /** Go back through sign-in once. Rejects with a setup error if that already happened a moment ago. */
  reauth?: () => Promise<void>
  backgrounds?: Backgrounds
  store: KeyValueStore
  isOnline?: () => boolean
  today?: () => string
}

export const KEYS = {
  legacy: 'sadhana-diaries:v1',
  cache: (uid: string) => `sadhana-diaries:v2:${uid}`,
  imported: (uid: string) => `sadhana-diaries:imported:${uid}`,
}

const SETUP_MESSAGE =
  'You are signed in, but the database did not accept your login. This is a setup problem, not a problem with your account. See SETUP.md, "Connect Supabase to Supabase".'

/**
 * Owns the diary for one signed-in person: shows this device's copy at once, checks it against the account in
 * the background, saves every change, and offers newer data from other devices. No React in here, so it is easy to test.
 */
export class DiaryRuntime {
  private state: RuntimeState = { phase: 'booting', diary: emptyDiary(), sync: 'idle', offer: null, legacy: null, failure: null }
  private listeners = new Set<() => void>()
  private engine: Engine | null = null
  private lastCheck = Date.now()
  private uploadedImage: string | null = null
  private redirected = false
  private readonly deps: RuntimeDeps
  private readonly remote: boolean

  constructor(deps: RuntimeDeps) {
    this.deps = deps
    this.remote = !!deps.rpc
  }

  /* ------------------------------------------------------------ observable state */
  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }
  getState = (): RuntimeState => this.state
  private set(patch: Partial<RuntimeState>): void {
    this.state = { ...this.state, ...patch }
    this.listeners.forEach((l) => l())
  }

  private get online(): boolean {
    return this.deps.isOnline ? this.deps.isOnline() : navigator.onLine
  }
  private get today(): string {
    return (this.deps.today ?? todayIST)()
  }
  private read<T>(key: string): T | null {
    try {
      return JSON.parse(this.deps.store.get(key) || 'null') as T | null
    } catch {
      return null
    }
  }
  private write(key: string, v: unknown): void {
    this.deps.store.set(key, JSON.stringify(v))
  }
  private get cacheKey(): string {
    return KEYS.cache(this.deps.userId)
  }

  /** True while changes have not reached the account yet. */
  get dirty(): boolean {
    return !!this.engine?.dirty
  }

  /* ------------------------------------------------------------ boot */
  async boot(): Promise<void> {
    try {
      if (this.remote) await this.bootRemote()
      else this.bootLocal()
    } catch (e) {
      const err = e as Error & { setup?: boolean }
      console.error(e)
      this.set({
        phase: 'failed',
        failure: err.setup
          ? { message: err.message, setup: true }
          : {
              message: this.online
                ? 'Could not load your diary. ' + (err.message || '')
                : 'You are offline and this device has no saved copy of your diary yet.',
            },
      })
    }
  }

  private bootLocal(): void {
    const saved = this.read<Diary>(KEYS.legacy)
    this.set({ phase: 'ready', diary: { ...emptyDiary(), ...saved } })
  }

  private async bootRemote(): Promise<void> {
    const { rpc, refreshAuth, userId } = this.deps
    const engine = createEngine({
      rpc: rpc!,
      refreshAuth,
      status: (state) => this.set({ sync: state }),
      storage: { read: () => this.read<PersistedState>(this.cacheKey), write: (v) => this.write(this.cacheKey, v) },
    })
    this.engine = engine

    /* A copy saved on this device is shown straight away and checked against the account in the background.
       Only a first visit (nothing saved here yet) has to wait for the network. */
    const cached = this.read<PersistedState>(this.cacheKey)
    const fromDevice = !!cached?.data
    let diary: Diary
    if (cached?.data) {
      engine.restore(cached)
      diary = { ...emptyDiary(), ...cached.data }
    } else {
      try {
        diary = { ...emptyDiary(), ...(await engine.pull()) }
      } catch (e) {
        const pe = e as PullError
        if (pe.noToken) {
          this.redirected = true
          await this.deps.reauth?.()
          return
        }
        if (pe.kind === 'auth') throw Object.assign(new Error(SETUP_MESSAGE), { setup: true })
        throw e
      }
    }

    /* First visit: use the name from the sign-up form. */
    if (this.deps.userName && !diary.profile.name) {
      diary = produce(diary, (d) => {
        d.profile.name = this.deps.userName
      })
      engine.changed(diary)
    }

    /* A diary saved in this browser before accounts existed: offer to bring it in, once. */
    const legacy = this.read<Diary>(KEYS.legacy)
    const wantsLegacy = !!legacy && !isEmpty(legacy) && !this.deps.store.get(KEYS.imported(userId)) && this.online

    if (!this.redirected) {
      this.set({ phase: 'ready', diary, legacy: wantsLegacy ? { empty: isEmpty(diary) } : null })
      void this.signBackground()
      if (fromDevice) void this.backgroundCheck()
    }
  }

  /* ------------------------------------------------------------ changes */
  /** Change the diary. Write the change the way the old code did: mutate the draft. */
  update = (recipe: (draft: Draft<Diary>) => void): void => {
    const next = produce(this.state.diary, (d) => {
      recipe(d)
      reconcile(d as Diary, this.today)
    })
    if (next === this.state.diary) return
    this.set({ diary: next })
    this.persist(next)
  }

  private persist(next: Diary): void {
    if (this.engine) {
      this.engine.changed(next)
      this.handleBackground(next) // after saving: it may make a newer change of its own
    } else
      try {
        this.write(KEYS.legacy, next)
      } catch {
        /* storage full or blocked */
      }
  }

  /* ------------------------------------------------------------ background artwork */
  private async signBackground(): Promise<void> {
    const { backgrounds } = this.deps
    const path = this.state.diary.profile.bgPath
    if (!backgrounds || !path) return
    try {
      const url = await backgrounds.sign(path)
      if (!url || this.state.diary.profile.bgPath !== path) return
      const next = produce(this.state.diary, (d) => {
        d.profile.bgImage = url
      })
      this.set({ diary: next })
      this.engine?.changed(next) // keeps bg_path in step: it is only saved while an image is set
    } catch {
      /* artwork is cosmetic; the diary still loads */
    }
  }

  private handleBackground(d: Diary): void {
    const { backgrounds } = this.deps
    if (!backgrounds || !this.engine) return
    const img = d.profile.bgImage
    if (img?.startsWith('data:') && img !== this.uploadedImage) {
      this.uploadedImage = img
      const old = d.profile.bgPath
      backgrounds.upload(img, this.deps.userId).then(
        (path) => {
          this.update((draft) => {
            draft.profile.bgPath = path
          })
          void this.engine?.flush().then((ok) => {
            if (ok && old && old !== path) void backgrounds.remove(old)
          })
        },
        () => {
          this.uploadedImage = null
          this.notice('Background could not be uploaded.')
        },
      )
    } else if (img === '' && d.profile.bgPath) {
      // cleared on purpose; undefined just means it has not loaded yet
      const old = d.profile.bgPath
      this.uploadedImage = null
      this.update((draft) => {
        delete draft.profile.bgPath
      })
      void this.engine.flush().then((ok) => {
        if (ok) void backgrounds.remove(old)
      })
    }
  }

  /* ------------------------------------------------------------ messages that fade away */
  private noticeListeners = new Set<(text: string) => void>()
  onNotice = (fn: (text: string) => void): (() => void) => {
    this.noticeListeners.add(fn)
    return () => {
      this.noticeListeners.delete(fn)
    }
  }
  private notice(text: string): void {
    this.noticeListeners.forEach((l) => l(text))
  }

  /* ------------------------------------------------------------ the account vs this device */
  /** After showing this device's copy: send anything not yet synced, then compare with the account. */
  private async backgroundCheck(): Promise<void> {
    const engine = this.engine!
    try {
      if (engine.dirty && !(await engine.flush())) return // offline or rejected: the status already says so
      if (engine.dirty) return // edited meanwhile: the next check will compare
      const before = engine.snapshot
      const fresh = await engine.fetch()
      this.deps.store.remove('sadhana-diaries:reauth')
      if (engine.snapshot === before) this.compare(fresh) // a save finished meanwhile: this answer is already out of date
    } catch (e) {
      const pe = e as PullError
      if (pe.noToken) {
        this.redirected = true
        this.deps.reauth?.().catch((err: Error) => this.set({ phase: 'failed', failure: { message: err.message, setup: true } }))
        return
      }
      if (pe.kind === 'auth') {
        this.set({ phase: 'failed', failure: { message: SETUP_MESSAGE, setup: true } })
        return
      }
      this.set({ sync: 'offline' })
    }
  }

  private compare(fresh: Diary): void {
    const engine = this.engine!
    if (engine.dirty || stable(toRows(fresh)) === stable(engine.snapshot)) return
    this.set({ offer: fresh })
  }

  /** Switch to the newer copy from the account. Nothing typed in a form is lost: forms keep their own state. */
  applyOffer = (): void => {
    const fresh = this.state.offer
    if (!fresh || !this.engine) return
    if (this.engine.dirty) {
      this.set({ offer: null })
      return
    }
    this.engine.adopt(fresh)
    this.set({ diary: { ...emptyDiary(), ...fresh }, offer: null })
    void this.signBackground()
  }

  /** The tab came back to the front: look for changes made on another device. */
  async onVisible(): Promise<void> {
    const engine = this.engine
    if (!engine || engine.dirty || Date.now() - this.lastCheck < 15000 || !this.online) return
    this.lastCheck = Date.now()
    try {
      this.compare(await engine.peek())
    } catch {
      /* offline or signed out: nothing to do */
    }
  }
  onHidden(): void {
    void this.engine?.flush()
  }
  onOnline(): void {
    void this.engine?.retryNow()
  }
  onPageHide(): void {
    if (this.engine?.dirty) void this.engine.flush()
  }
  retry = (): void => {
    void this.engine?.retryNow()
  }
  flush = async (): Promise<boolean> => (this.engine ? this.engine.flush() : true)

  /* ------------------------------------------------------------ an older diary saved before accounts */
  resolveLegacy = async (accept: boolean): Promise<void> => {
    const engine = this.engine
    this.set({ legacy: null })
    this.deps.store.set(KEYS.imported(this.deps.userId), '1')
    if (!accept || !engine) return
    const legacy = this.read<Diary>(KEYS.legacy)
    const merged = mergeLegacy(this.state.diary, legacy)
    this.set({ diary: merged.data })
    engine.changed(merged.data)
    await engine.flush()
  }

  /* ------------------------------------------------------------ leaving */
  /** Forget this device's copy (after a clean sign-out or account deletion). */
  forgetDevice(): void {
    this.engine?.stop()
    this.deps.store.remove(this.cacheKey)
    this.deps.store.remove(KEYS.imported(this.deps.userId))
  }
  stop(): void {
    this.engine?.stop()
  }
}
