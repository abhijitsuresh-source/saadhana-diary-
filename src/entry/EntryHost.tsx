import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Icon } from '../ui/Icon'
import { Modal } from '../ui/Modal'
import { EntryForm } from './EntryForm'
import { JapaForm } from './JapaForm'
import type { Category, EntryKind } from './build'

export type EntryRequest = { step: 'choose' } | { step: 'japa'; editId?: string } | { step: 'form'; kind: EntryKind; category?: Category; editId?: string }

interface Api {
  open: (r?: EntryRequest) => void
  close: () => void
}
const Ctx = createContext<Api | null>(null)

/** Open the "new entry" dialog from anywhere: `open()`, or `open({ step: 'form', kind: 'sankalpa', editId })`. */
export function useEntry(): Api {
  const api = useContext(Ctx)
  if (!api) throw new Error('useEntry must be used inside <EntryHost>')
  return api
}

const CHOICES: { title: string; hint: string; to: EntryRequest }[] = [
  { title: 'New sankalpa', hint: 'Fixed duration, count-based, or both', to: { step: 'form', kind: 'sankalpa' } },
  { title: 'New sadhana', hint: 'Daily, special tithi, festival, or collective', to: { step: 'form', kind: 'sadhana' } },
  { title: 'Random japa entry', hint: 'One-off japa or experience note', to: { step: 'japa' } },
]

/** Owns the new-entry dialog: a choice of what to add, then the right form. */
export function EntryHost({ children }: { children: ReactNode }) {
  const [req, setReq] = useState<EntryRequest | null>(null)
  const open = useCallback((r: EntryRequest = { step: 'choose' }) => setReq(r), [])
  const close = useCallback(() => setReq(null), [])
  const api = useMemo(() => ({ open, close }), [open, close])

  const editing = (req?.step === 'form' || req?.step === 'japa') && !!req.editId
  const title = req?.step === 'japa' ? (editing ? 'Edit japa entry' : 'Random japa entry') : editing ? 'Edit' : 'New entry'
  const subtitle =
    req?.step === 'choose' ? 'Choose what you want to note.' : req?.step === 'japa' ? 'Type or dictate your note.' : undefined

  return (
    <Ctx.Provider value={api}>
      {children}
      <Modal open={!!req} onClose={close} title={title} subtitle={subtitle} size={req?.step === 'form' ? 'lg' : 'md'}>
        {req?.step === 'choose' && (
          <div className="py-md flex flex-col gap-sm">
            {CHOICES.map((c) => (
              <button
                key={c.title}
                type="button"
                onClick={() => setReq(c.to)}
                className="w-full text-left p-md rounded border border-outline-variant bg-surface-container-low hover:bg-surface-container flex items-center justify-between gap-md"
              >
                <div>
                  <span className="font-title text-title-sm text-on-surface block">{c.title}</span>
                  <span className="font-body text-body-sm text-on-surface-variant block">{c.hint}</span>
                </div>
                <Icon name="chevron_right" className="text-on-surface-variant" />
              </button>
            ))}
          </div>
        )}
        {req?.step === 'japa' && (
          <JapaForm key={req.editId ?? 'new'} editId={req.editId} onBack={req.editId ? close : () => setReq({ step: 'choose' })} onSaved={close} />
        )}
        {req?.step === 'form' && (
          <EntryForm
            key={req.editId ?? req.kind + (req.category ?? '')}
            kind={req.kind}
            category={req.category}
            editId={req.editId}
            onDone={close}
            onBack={req.editId ? undefined : () => setReq({ step: 'choose' })}
            onCancel={close}
          />
        )}
      </Modal>
    </Ctx.Provider>
  )
}
