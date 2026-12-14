interface Option<T extends string> {
  value: T
  label: string
  icon?: never
}

const ON = 'bg-surface-container-lowest text-on-surface border border-outline-variant'
const OFF = 'text-on-surface-variant border border-transparent'

/** A small switch between two or three choices, like Mala / Count or Type / Dictate. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  className = '',
}: {
  value: T
  options: Option<T>[]
  onChange: (v: T) => void
  label: string
  className?: string
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`inline-flex rounded bg-surface-container-low p-0.5 border border-outline-variant ${className}`}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`px-sm py-0.5 rounded font-body text-body-sm ${o.value === value ? ON : OFF}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Same idea, spread across the full width (used inside dialogs). */
export function SegmentedGrid<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: { value: T; label: string; icon?: ReactIcon }[]
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="grid grid-cols-2 gap-xs p-xs rounded bg-surface-container-low border border-outline-variant"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`py-xs px-sm rounded flex items-center justify-center gap-xs ${o.value === value ? ON : OFF}`}
        >
          {o.icon}
          <span className="font-label text-label-lg">{o.label}</span>
        </button>
      ))}
    </div>
  )
}
type ReactIcon = import('react').ReactNode
