import { createContext, useCallback, useContext, useState } from 'react'
import type { ReactNode } from 'react'
import { BTN_PRIMARY, BTN_SECONDARY, INPUT } from './classes'
import { Modal, ModalFooter } from './Modal'

interface ConfirmOptions {
  title: string
  message?: string
  confirmLabel?: string
  cancelLabel?: string
}
interface AskOptions extends ConfirmOptions {
  label: string
  placeholder?: string
  initial?: string
}

interface Api {
  /** Ask yes or no. Resolves true on yes. */
  confirm: (o: ConfirmOptions) => Promise<boolean>
  /** Ask for a line of text. Resolves null if cancelled. */
  ask: (o: AskOptions) => Promise<string | null>
}

type Request =
  | ({ kind: 'confirm'; resolve: (v: boolean) => void } & ConfirmOptions)
  | ({ kind: 'ask'; resolve: (v: string | null) => void } & AskOptions)

const Ctx = createContext<Api | null>(null)
export function useDialogs(): Api {
  const api = useContext(Ctx)
  if (!api) throw new Error('useDialogs must be used inside <DialogProvider>')
  return api
}

/** Nicer, accessible replacements for the browser's confirm() and prompt(). */
export function DialogProvider({ children }: { children: ReactNode }) {
  const [req, setReq] = useState<Request | null>(null)
  const [text, setText] = useState('')

  const confirm = useCallback((o: ConfirmOptions) => new Promise<boolean>((resolve) => setReq({ kind: 'confirm', resolve, ...o })), [])
  const ask = useCallback(
    (o: AskOptions) =>
      new Promise<string | null>((resolve) => {
        setText(o.initial ?? '')
        setReq({ kind: 'ask', resolve, ...o })
      }),
    [],
  )

  const finish = (yes: boolean) => {
    if (!req) return
    if (req.kind === 'confirm') req.resolve(yes)
    else req.resolve(yes ? text : null)
    setReq(null)
  }

  return (
    <Ctx.Provider value={{ confirm, ask }}>
      {children}
      <Modal open={!!req} onClose={() => finish(false)} title={req?.title ?? ''} size="sm">
        {req && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              finish(true)
            }}
            className="pt-md flex flex-col gap-md"
          >
            {req.message && <p className="font-body text-body-md text-on-surface-variant">{req.message}</p>}
            {req.kind === 'ask' && (
              <label className="flex flex-col gap-xs">
                <span className="font-label text-label-lg text-on-surface">{req.label}</span>
                <input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={req.placeholder} className={INPUT} />
              </label>
            )}
            <ModalFooter end>
              <button type="button" className={BTN_SECONDARY} onClick={() => finish(false)}>
                {req.cancelLabel ?? 'Cancel'}
              </button>
              <button type="submit" className={BTN_PRIMARY}>
                {req.confirmLabel ?? 'OK'}
              </button>
            </ModalFooter>
          </form>
        )}
      </Modal>
    </Ctx.Provider>
  )
}
