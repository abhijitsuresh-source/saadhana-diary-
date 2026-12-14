import { useState } from 'react'
import { conversionHint, fromCounts, toCounts } from '../domain/format'
import { INPUT_MONO, LABEL, HINT } from './classes'
import { Segmented } from './Segmented'

export type Unit = 'mala' | 'count'

/** State for a box that takes malas or counts. The diary always stores counts. */
export function useCountField(malaSize: number, initialCount = 0, initialUnit: Unit = 'count') {
  const [unit, setUnitState] = useState<Unit>(initialUnit)
  const [text, setText] = useState(() => String(fromCounts(initialCount, initialUnit, malaSize)))
  const count = toCounts(text, unit, malaSize)
  return {
    unit,
    text,
    count,
    malaSize,
    setText: (v: string) => setText(v),
    /** Switch between malas and counts, converting what is typed. */
    setUnit(u: Unit) {
      const n = count
      setUnitState(u)
      setText(String(fromCounts(n, u, malaSize)))
    },
    /** Replace the value (in counts), optionally changing the unit. */
    reset(c: number, u: Unit = unit) {
      setUnitState(u)
      setText(String(fromCounts(c, u, malaSize)))
    },
  }
}
export type CountFieldState = ReturnType<typeof useCountField>

/** A number box with a Mala / Count switch and a live conversion line. */
export function CountField({
  field,
  id,
  label,
  placeholder,
  min = 0,
}: {
  field: CountFieldState
  id: string
  label: (unit: Unit) => string
  placeholder?: (unit: Unit) => string
  min?: number
}) {
  const hint = conversionHint(field.count, field.unit, field.malaSize)
  return (
    <div>
      <div className="flex items-center justify-between mb-xs">
        <label htmlFor={id} className={LABEL}>
          {label(field.unit)}
        </label>
        <Segmented<Unit>
          label="Unit"
          value={field.unit}
          onChange={field.setUnit}
          options={[
            { value: 'mala', label: 'Mala' },
            { value: 'count', label: 'Count' },
          ]}
        />
      </div>
      <input
        id={id}
        type="number"
        min={min}
        step="any"
        inputMode="decimal"
        value={field.text}
        placeholder={placeholder?.(field.unit)}
        onChange={(e) => field.setText(e.target.value)}
        className={INPUT_MONO}
      />
      <p className={`${HINT} mt-xs min-h-[1em]`}>{hint}</p>
    </div>
  )
}
