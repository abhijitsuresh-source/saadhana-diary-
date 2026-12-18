import { useState } from 'react'
import { nowHHMM } from '../../domain/dates'
import { fromCounts, toCounts, malaSizeOf } from '../../domain/format'
import type { Practice, Profile } from '../../domain/types'
import { BTN_PRIMARY, BTN_SECONDARY, BTN_DANGER_SOFT, INPUT_MONO } from '../../ui/classes'
import { Icon } from '../../ui/Icon'
import { Modal, ModalFooter } from '../../ui/Modal'

/** Note when a sitting was completed. */
export function TimeDialog({
  title,
  value,
  onSave,
  onClose,
}: {
  title: string
  value: string
  onSave: (time: string) => void
  onClose: () => void
}) {
  const [time, setTime] = useState(value || nowHHMM())
  return (
    <Modal open onClose={onClose} title={title} subtitle="Note when you completed this sitting." size="sm">
      <div className="py-md flex items-center justify-between gap-md">
        <label htmlFor="sitting-time-input" className="font-body text-body-md text-on-surface">
          Time done
        </label>
        <div className="flex items-center gap-xs">
          <input
            id="sitting-time-input"
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className={`${INPUT_MONO} w-auto`}
          />
          <button
            type="button"
            onClick={() => setTime(nowHHMM())}
            className="px-sm py-xs rounded border border-outline-variant bg-surface-container-low text-on-surface-variant hover:bg-surface-container font-body text-body-sm"
          >
            Now
          </button>
        </div>
      </div>
      <ModalFooter end>
        <button type="button" className={BTN_SECONDARY} onClick={() => onSave('')}>
          Clear
        </button>
        <button type="button" className={BTN_PRIMARY} onClick={() => onSave(time)}>
          Save time
        </button>
      </ModalFooter>
    </Modal>
  )
}

export interface AdjustResult {
  unit: 'mala' | 'count'
  log: { status: 'done' | 'skipped'; count: number; time?: string }
}

/** Change today's count or time for one practice, or mark it skipped. */
export function AdjustDialog({
  practice,
  current,
  profile,
  onSave,
  onClose,
  when = 'today',
  onClear,
}: {
  practice: Practice
  current: { count: number; time: string } | null
  profile: Profile
  onSave: (r: AdjustResult) => void
  onClose: () => void
  /** Wording for the day being edited. */
  when?: string
  /** Given when there is a log that can be removed. */
  onClear?: () => void
}) {
  const size = malaSizeOf(profile)
  const [unit, setUnit] = useState<'mala' | 'count'>(practice.unit === 'mala' ? 'mala' : 'count')
  const [text, setText] = useState(() =>
    String(fromCounts(current ? current.count : practice.target, practice.unit === 'mala' ? 'mala' : 'count', size)),
  )
  const [time, setTime] = useState(current?.time ?? '')

  const count = toCounts(text, unit, size)
  const switchUnit = (u: 'mala' | 'count') => {
    const n = count
    setUnit(u)
    setText(String(fromCounts(n, u, size)))
  }
  const step = (d: number) => setText(String(Math.max(0, (parseFloat(text) || 0) + d)))
  const preview = unit === 'mala' ? `${count} counts` : `${Math.round((count / size) * 10) / 10} malas`
  const seg = (on: boolean) =>
    `px-sm py-xs rounded ${on ? 'bg-surface-container-lowest text-on-surface border border-outline-variant' : 'text-on-surface-variant border border-transparent'}`

  return (
    <Modal open onClose={onClose} title={practice.name} subtitle="Update count, note time done, or mark skipped." size="sm">
      <div className="py-md flex flex-col gap-md">
        <div className="flex items-center justify-between gap-md">
          <div>
            <span className="font-body text-body-md text-on-surface block">Count completed {when}</span>
            <span className="font-body text-body-sm text-on-surface-variant block">{preview}</span>
          </div>
          <div className="flex items-center gap-xs">
            <button
              type="button"
              aria-label="Decrease count"
              onClick={() => step(-1)}
              className="w-9 h-9 rounded border border-outline-variant bg-surface-container-low text-on-surface flex items-center justify-center"
            >
              <Icon name="remove" />
            </button>
            <input
              aria-label="Count"
              type="number"
              min={0}
              step="any"
              value={text}
              onChange={(e) => setText(e.target.value)}
              className={`${INPUT_MONO} w-20 text-center`}
            />
            <button
              type="button"
              aria-label="Increase count"
              onClick={() => step(1)}
              className="w-9 h-9 rounded border border-outline-variant bg-surface-container-low text-on-surface flex items-center justify-center"
            >
              <Icon name="add" />
            </button>
          </div>
        </div>
        <div className="flex items-center justify-between gap-md pt-sm border-t border-outline-variant">
          <span className="font-body text-body-md text-on-surface">Target format</span>
          <div
            role="group"
            aria-label="Target format"
            className="grid grid-cols-2 gap-xs p-xs rounded bg-surface-container-low border border-outline-variant"
          >
            <button
              type="button"
              aria-pressed={unit === 'mala'}
              onClick={() => switchUnit('mala')}
              className={`${seg(unit === 'mala')} font-body text-body-sm`}
            >
              Malas ({size})
            </button>
            <button
              type="button"
              aria-pressed={unit === 'count'}
              onClick={() => switchUnit('count')}
              className={`${seg(unit === 'count')} font-body text-body-sm`}
            >
              Count
            </button>
          </div>
        </div>
        <div className="flex items-center justify-between gap-md pt-sm border-t border-outline-variant">
          <label htmlFor="adjust-time-input" className="font-body text-body-md text-on-surface">
            Time done (optional)
          </label>
          <div className="flex items-center gap-xs">
            <input
              id="adjust-time-input"
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className={`${INPUT_MONO} w-auto`}
            />
            <button
              type="button"
              onClick={() => setTime(nowHHMM())}
              className="px-sm py-xs rounded border border-outline-variant bg-surface-container-low text-on-surface-variant hover:bg-surface-container font-body text-body-sm"
            >
              Now
            </button>
          </div>
        </div>
      </div>
      <ModalFooter>
        {onClear && (
          <button type="button" className={BTN_SECONDARY} onClick={onClear}>
            Clear entry
          </button>
        )}
        <button type="button" className={BTN_DANGER_SOFT} onClick={() => onSave({ unit, log: { status: 'skipped', count: 0 } })}>
          Mark skipped
        </button>
        <button
          type="button"
          className={BTN_PRIMARY}
          onClick={() =>
            onSave({ unit, log: count ? { status: 'done', count, time: time || nowHHMM() } : { status: 'skipped', count: 0 } })
          }
        >
          Save
        </button>
      </ModalFooter>
    </Modal>
  )
}
