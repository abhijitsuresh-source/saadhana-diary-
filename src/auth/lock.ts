/**
 * A passcode that must be entered to see the diary. Only a salted hash is kept (in the profile, so the lock
 * follows the account to every device). The passcode itself is never stored or sent.
 */
export interface LockSetting {
  salt: string
  hash: string
  /** Minutes of inactivity before the diary locks itself (0 = only when the page is reopened). */
  minutes: number
}

const ITERATIONS = 210_000
const enc = new TextEncoder()
const toHex = (b: ArrayBuffer | Uint8Array): string => [...new Uint8Array(b instanceof Uint8Array ? b.buffer : b)].map((x) => x.toString(16).padStart(2, '0')).join('')

async function derive(passcode: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(passcode), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: ITERATIONS }, key, 256)
  return toHex(bits)
}

export async function makeLock(passcode: string, minutes: number): Promise<LockSetting> {
  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)))
  return { salt, hash: await derive(passcode, salt), minutes }
}

export async function checkPasscode(passcode: string, lock: LockSetting): Promise<boolean> {
  return (await derive(passcode, lock.salt)) === lock.hash
}

export const MIN_PASSCODE = 4

/** The lock stored in a profile, if it is well formed. */
export function lockOf(profile: Record<string, unknown>): LockSetting | null {
  const l = profile.lock as Partial<LockSetting> | undefined
  return l && typeof l.salt === 'string' && typeof l.hash === 'string' ? { salt: l.salt, hash: l.hash, minutes: Number(l.minutes) || 0 } : null
}
