import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/AuthProvider'
import { isConfigured } from '../../lib/supabase'
import { deleteAccount, downloadData, signOutFlow } from '../../store/account'
import { useDiary, useRuntime } from '../../store/DiaryProvider'
import { CARD, HINT } from '../../ui/classes'
import { useDialogs } from '../../ui/Dialogs'

const BTN =
  'inline-flex items-center gap-xs px-md py-sm rounded bg-surface-container-low border border-outline-variant text-on-surface hover:bg-surface-container w-fit transition-colors font-label text-label-lg'

/** Download, sign out, delete. Only shown when the diary lives in an account. */
export function AccountCard() {
  const auth = useAuth()
  const rt = useRuntime()
  const { diary } = useDiary()
  const { confirm, ask } = useDialogs()
  const navigate = useNavigate()
  const [message, setMessage] = useState('')
  if (!isConfigured || auth.status !== 'in') return null
  const user = auth.user

  const signOutNow = async () => {
    const left = await signOutFlow(rt, user.id, () =>
      confirm({
        title: 'Sign out?',
        message: 'Some changes have not reached your account yet. They stay on this device and sync when you sign back in.',
        confirmLabel: 'Sign out anyway',
      }),
    )
    if (left) navigate('/login', { replace: true })
  }

  const remove = async () => {
    const sure = await confirm({
      title: 'Delete your account?',
      message: 'This deletes your account and every sadhana, log and entry in it. It cannot be undone.',
      confirmLabel: 'Continue',
    })
    if (!sure) return
    const typed = await ask({ title: 'Type DELETE to confirm', label: 'Type DELETE', confirmLabel: 'Delete everything' })
    if (typed !== 'DELETE') return
    const r = await deleteAccount(rt, user.id)
    if (!r.ok) {
      setMessage('Could not delete the account: ' + r.error)
      return
    }
    if (!r.loginRemoved)
      await confirm({
        title: 'Almost done',
        message: 'Your diary was deleted, but your login could not be removed automatically. Please contact support.',
        confirmLabel: 'OK',
        cancelLabel: 'Close',
      })
    navigate('/login?deleted=1', { replace: true })
  }

  return (
    <article className={CARD}>
      <div className="flex items-baseline justify-between gap-sm pb-sm border-b border-outline-variant">
        <h2 className="font-title text-title-md text-on-surface">Account</h2>
        <span className="font-mono text-mono-md text-on-surface-variant">{user.email || user.name}</span>
      </div>
      <p className={HINT}>Your diary is saved to your account and works on any device you sign in on.</p>
      <div className="flex flex-wrap gap-sm">
        <button type="button" className={BTN} onClick={() => downloadData(diary)}>
          Download my data
        </button>
        <button type="button" className={BTN} onClick={() => void signOutNow()}>
          Sign out
        </button>
        <button type="button" className={`${BTN} !text-[#b3261e]`} onClick={() => void remove()}>
          Delete account
        </button>
      </div>
      {message && (
        <p role="alert" className={HINT}>
          {message}
        </p>
      )}
    </article>
  )
}
