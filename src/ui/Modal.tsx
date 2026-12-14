import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'
import { Icon } from './Icon'

const SIZES = { sm: 'max-w-[24rem]', md: 'max-w-[28rem]', lg: 'max-w-[48rem]' } as const

/** A dialog built on the browser's own <dialog>: focus is trapped, Escape closes, the page behind is inert. */
export function Modal({
  open,
  onClose,
  title,
  subtitle,
  size = 'md',
  leading,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string
  size?: keyof typeof SIZES
  leading?: ReactNode
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className={`m-auto w-full ${SIZES[size]} max-h-[90vh] overflow-y-auto rounded-lg bg-surface-container-lowest border border-outline-variant p-lg text-on-surface`}
    >
      {open && (
        <>
          <header className="flex items-start justify-between gap-md pb-md border-b border-outline-variant">
            <div className="flex items-center gap-md">
              {leading}
              <div>
                <h2 id={titleId} className="font-headline text-headline-md text-on-surface">
                  {title}
                </h2>
                {subtitle && <p className="font-body text-body-sm text-on-surface-variant">{subtitle}</p>}
              </div>
            </div>
            <button
              type="button"
              aria-label="Close dialog"
              onClick={onClose}
              className="inline-flex items-center justify-center w-8 h-8 rounded bg-surface-container-low text-on-surface hover:bg-surface-container"
            >
              <Icon name="close" />
            </button>
          </header>
          {children}
        </>
      )}
    </dialog>
  )
}

/** Footer row for dialogs. */
export function ModalFooter({ children, end = false }: { children: ReactNode; end?: boolean }) {
  return (
    <footer className={`pt-md border-t border-outline-variant flex items-center gap-sm ${end ? 'justify-end' : 'justify-between'}`}>
      {children}
    </footer>
  )
}
