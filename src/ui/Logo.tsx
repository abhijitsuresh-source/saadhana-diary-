import logoUrl from '../assets/logo.png'

/** The lotus logo. Decorative by default (it sits next to the name); give `label` where it stands alone. */
export function Logo({ size = 36, label }: { size?: number; label?: string }) {
  return (
    <img src={logoUrl} width={size} height={size} alt={label ?? ''} decoding="async" draggable={false} className="shrink-0 select-none" />
  )
}
