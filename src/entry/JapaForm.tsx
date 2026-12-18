import { useState } from 'react'
import { malaSizeOf } from '../domain/format'
import { newId, today } from '../domain/dates'
import { useDiary } from '../store/DiaryProvider'
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, LABEL } from '../ui/classes'
import { CountField, useCountField } from '../ui/CountField'
import { Icon } from '../ui/Icon'
import { ModalFooter } from '../ui/Modal'
import { SegmentedGrid } from '../ui/Segmented'
import { appendText, useDictation } from './useDictation'

/** A quick one-off japa or experience note. */
export function JapaForm({ onBack, onSaved, editId }: { onBack: () => void; onSaved: () => void; editId?: string }) {
  const { diary, update } = useDiary()
  const old = editId ? diary.entries.find((e) => e.id === editId) : undefined
  const count = useCountField(malaSizeOf(diary.profile), old?.count ?? 0, 'count')
  const [mantra, setMantra] = useState(old?.mantra ?? '')
  const [note, setNote] = useState(old?.note ?? '')
  const [date, setDate] = useState(old?.date ?? today())
  const [mode, setMode] = useState<'type' | 'dictate'>('type')
  const dictation = useDictation((t) => setNote((n) => appendText(n, t)))

  const pick = (m: 'type' | 'dictate') => {
    setMode(m)
    if (m === 'type') dictation.stop()
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    dictation.stop()
    if (!count.count && !mantra.trim() && !note.trim()) return
    update((d) => {
      const next = { date: date || today(), count: count.count || undefined, mantra: mantra.trim(), note: note.trim() }
      const e = old ? d.entries.find((x) => x.id === old.id) : undefined
      if (e) Object.assign(e, next)
      else d.entries.push({ id: newId(), ...next })
    })
    onSaved()
  }

  return (
    <form onSubmit={submit} className="py-md flex flex-col gap-md">
      <SegmentedGrid
        label="How to add your note"
        value={mode}
        onChange={pick}
        options={[
          { value: 'type', label: 'Type', icon: <Icon name="edit_note" size={16} /> },
          { value: 'dictate', label: 'Dictate', icon: <Icon name="mic" size={16} /> },
        ]}
      />
      {mode === 'dictate' && (
        <div className="p-md rounded bg-secondary-container text-on-secondary-container flex items-center justify-between gap-md">
          <div className="min-w-0">
            <p className="font-title text-title-sm">Speak your note</p>
            <p className="font-body text-body-sm" role="status">
              {dictation.hint || 'Say mantra, count, or experience'}
            </p>
          </div>
          <button
            type="button"
            onClick={dictation.toggle}
            aria-label={dictation.listening ? 'Stop voice dictation' : 'Start voice dictation'}
            className={`shrink-0 w-10 h-10 rounded-full bg-secondary text-on-secondary flex items-center justify-center ${dictation.listening ? 'animate-pulse' : ''}`}
          >
            <Icon name="mic" size={20} />
          </button>
        </div>
      )}
      <CountField
        field={count}
        id="japa-count"
        label={() => 'Japa count (optional)'}
        placeholder={(u) => (u === 'mala' ? 'e.g. 1' : 'e.g. 108')}
      />
      <label className="flex flex-col gap-xs">
        <span className={LABEL}>Date</span>
        <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} className={INPUT} />
      </label>
      <label className="flex flex-col gap-xs">
        <span className={LABEL}>Mantra chanted or recited (optional)</span>
        <input
          type="text"
          value={mantra}
          onChange={(e) => setMantra(e.target.value)}
          placeholder="e.g. Om Namo Bhagavate Vasudevaya"
          className={INPUT}
        />
      </label>
      <label className="flex flex-col gap-xs">
        <span className={LABEL}>Insight or experience (optional)</span>
        <textarea
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Quietness felt during sitting..."
          className={INPUT}
        />
      </label>
      <ModalFooter>
        <button
          type="button"
          className={BTN_SECONDARY}
          onClick={() => {
            dictation.stop()
            onBack()
          }}
        >
          {editId ? 'Cancel' : 'Back'}
        </button>
        <button type="submit" className={BTN_PRIMARY}>
          Save entry
        </button>
      </ModalFooter>
    </form>
  )
}
