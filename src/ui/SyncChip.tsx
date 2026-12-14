import { useEffect, useState } from 'react'
import { isConfigured } from '../lib/supabase'
import { reauth } from '../auth/session'
import { useDiaryState, useRuntime } from '../store/DiaryProvider'

interface Message {
  text: string
  bad?: boolean
  onClick?: () => void
  hideAfter?: number
}

/** The small status pill in the corner: saving, offline, newer data from another device, and so on. */
export function SyncChip() {
  const rt = useRuntime()
  const { sync, offer } = useDiaryState()
  const [notice, setNotice] = useState<string | null>(null)
  const [hiddenFor, setHiddenFor] = useState<string | null>(null)
  const [localHint, setLocalHint] = useState(!isConfigured)

  useEffect(
    () =>
      rt.onNotice((t) => {
        setNotice(t)
        setTimeout(() => setNotice(null), 5000)
      }),
    [rt],
  )
  useEffect(() => {
    if (localHint) {
      const t = setTimeout(() => setLocalHint(false), 4400)
      return () => clearTimeout(t)
    }
  }, [localHint])

  let m: Message | null = null
  if (offer) m = { text: 'Changes from another device. Tap to refresh.', onClick: rt.applyOffer }
  else if (notice) m = { text: notice, bad: true }
  else if (sync === 'saving') m = { text: 'Saving…' }
  else if (sync === 'saved') m = { text: 'Saved', hideAfter: 1500 }
  else if (sync === 'offline') m = { text: 'Offline. Saved on this device, will sync when you are back online.', bad: true }
  else if (sync === 'signedout')
    m = {
      text: 'Session expired. Tap to sign in again.',
      bad: true,
      onClick: () => {
        void reauth()
      },
    }
  else if (sync === 'error') m = { text: 'Could not save to your account. Tap to retry.', bad: true, onClick: rt.retry }
  else if (localHint) m = { text: 'Local mode: your diary stays in this browser.' }

  const key = m ? m.text : ''
  const hideAfter = m?.hideAfter
  useEffect(() => {
    if (!hideAfter) return
    const t = setTimeout(() => setHiddenFor(key), hideAfter)
    return () => clearTimeout(t)
  }, [key, hideAfter])
  const hidden = hiddenFor === key

  if (!m || hidden) return null
  const cls = `fixed right-3 bottom-3 z-50 max-w-[calc(100vw-24px)] px-md py-1.5 rounded-full border border-black/15 bg-white/95 shadow-md font-label text-body-sm ${m.bad ? 'text-[#b3261e]' : 'text-[#3b2f2f]'}`
  return m.onClick ? (
    <button type="button" role="status" aria-live="polite" onClick={m.onClick} className={cls}>
      {m.text}
    </button>
  ) : (
    <div role="status" aria-live="polite" className={cls}>
      {m.text}
    </div>
  )
}
