import { forgetLastUser, signOut } from '../auth/auth'
import { today } from '../domain/dates'
import type { Diary } from '../domain/types'
import { BACKGROUNDS, supabase } from '../lib/supabase'
import { KEYS } from './runtime'
import type { DiaryRuntime } from './runtime'

/** Save the whole diary as a .json file the person keeps. */
export function downloadData(diary: Diary): void {
  const copy = JSON.parse(JSON.stringify(diary)) as Diary
  delete copy.profile.bgImage
  const out = { exportedAt: new Date().toISOString(), app: 'Sadhana Diaries', diary: copy }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }))
  a.download = `sadhana-diary-${today()}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

/**
 * Sign out. Anything not yet saved to the account stays on this device (after asking), and syncs on next sign-in.
 * Returns false if the person changed their mind.
 */
export async function signOutFlow(rt: DiaryRuntime, userId: string, confirmUnsaved: () => Promise<boolean>): Promise<boolean> {
  await rt.flush()
  if (rt.dirty && !(await confirmUnsaved())) return false
  if (!rt.dirty) {
    rt.forgetDevice()
    forgetLastUser()
  }
  await signOut()
  void userId
  return true
}

export type DeleteResult = { ok: true; loginRemoved: boolean } | { ok: false; error: string }

/** Delete the diary, the uploaded artwork and the login itself. */
export async function deleteAccount(rt: DiaryRuntime, userId: string): Promise<DeleteResult> {
  const sb = supabase
  if (!sb) return { ok: false, error: 'Accounts are not set up.' }
  try {
    const files = await sb.storage.from(BACKGROUNDS).list(userId)
    if (files.data?.length) await sb.storage.from(BACKGROUNDS).remove(files.data.map((f) => `${userId}/${f.name}`))
    const r = await sb.rpc('delete_my_account')
    if (r.error) throw r.error
    rt.forgetDevice()
    forgetLastUser()
    localStorage.removeItem(KEYS.imported(userId))
    const gone = await sb.rpc('delete_my_login')
    await signOut()
    return { ok: true, loginRemoved: !gone.error }
  } catch (e) {
    return { ok: false, error: (e as Error).message || 'please try again.' }
  }
}
