import { useState } from 'react'
import { MIN_PASSCODE, checkPasscode, lockOf, makeLock } from '../../auth/lock'
import { useLock } from '../../shell/LockGate'
import { useDiary } from '../../store/DiaryProvider'
import { BTN_PRIMARY, BTN_SECONDARY, CARD, HINT, INPUT, LABEL } from '../../ui/classes'

const TIMEOUTS: [number, string][] = [
  [0, 'Only when I reopen the page'],
  [1, 'After 1 minute of no use'],
  [5, 'After 5 minutes of no use'],
  [15, 'After 15 minutes of no use'],
  [60, 'After 1 hour of no use'],
]

/** Set, change or remove the passcode that guards the diary. */
export function PrivacyCard() {
  const { diary, update } = useDiary()
  const { lock } = useLock()
  const current = lockOf(diary.profile)
  const [oldCode, setOldCode] = useState('')
  const [code, setCode] = useState('')
  const [again, setAgain] = useState('')
  const [minutes, setMinutes] = useState(current?.minutes ?? 5)
  const [message, setMessage] = useState('')
  const [bad, setBad] = useState(false)
  const say = (m: string, isBad = false) => {
    setMessage(m)
    setBad(isBad)
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (current && !(await checkPasscode(oldCode, current))) return say('Your current passcode is not right.', true)
    if (code.length < MIN_PASSCODE) return say(`Use at least ${MIN_PASSCODE} characters.`, true)
    if (code !== again) return say('The two passcodes do not match.', true)
    const next = await makeLock(code, minutes)
    update((d) => {
      d.profile.lock = next
    })
    setOldCode('')
    setCode('')
    setAgain('')
    say('Passcode saved. The diary now asks for it each time it opens.')
  }
  const saveTimeout = (m: number) => {
    setMinutes(m)
    if (!current) return
    update((d) => {
      d.profile.lock = { ...(current as object), minutes: m }
    })
  }
  const remove = async () => {
    if (!current || !(await checkPasscode(oldCode, current))) return say('Enter your current passcode to remove it.', true)
    update((d) => {
      delete d.profile.lock
    })
    setOldCode('')
    say('Passcode removed.')
  }

  return (
    <article className={CARD}>
      <div className="flex items-baseline justify-between gap-sm pb-sm border-b border-outline-variant">
        <h2 className="font-title text-title-md text-on-surface">Privacy lock</h2>
        <span className="font-body text-body-sm text-on-surface-variant">{current ? 'On' : 'Off'}</span>
      </div>
      <p className={HINT}>
        Signing in proves who you are; the lock decides who may read the diary on an already signed-in device. If you forget the passcode,
        it can only be reset from your Supabase project (see SETUP.md).
      </p>
      <form onSubmit={(e) => void save(e)} className="flex flex-col gap-sm">
        {current && (
          <input type="password" autoComplete="off" aria-label="Current passcode" placeholder="Current passcode" value={oldCode} onChange={(e) => setOldCode(e.target.value)} className={INPUT} />
        )}
        <input type="password" autoComplete="new-password" aria-label="New passcode" placeholder={current ? 'New passcode' : 'Choose a passcode'} value={code} onChange={(e) => setCode(e.target.value)} className={INPUT} />
        <input type="password" autoComplete="new-password" aria-label="Repeat passcode" placeholder="Repeat passcode" value={again} onChange={(e) => setAgain(e.target.value)} className={INPUT} />
        <label className="flex flex-col gap-xs">
          <span className={LABEL}>Lock the diary</span>
          <select value={minutes} onChange={(e) => saveTimeout(Number(e.target.value))} className={INPUT}>
            {TIMEOUTS.map(([m, l]) => (
              <option key={m} value={m}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap gap-sm">
          <button type="submit" className={BTN_PRIMARY}>
            {current ? 'Change passcode' : 'Turn on lock'}
          </button>
          {current && (
            <>
              <button type="button" className={BTN_SECONDARY} onClick={lock}>
                Lock now
              </button>
              <button type="button" className={BTN_SECONDARY} onClick={() => void remove()}>
                Remove lock
              </button>
            </>
          )}
        </div>
      </form>
      {message && (
        <p role="status" className={`font-body text-body-sm ${bad ? 'text-tertiary' : 'text-primary'}`}>
          {message}
        </p>
      )}
    </article>
  )
}
