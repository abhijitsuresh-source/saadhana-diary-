import { useState } from 'react'
import { DEFAULT_MALA } from '../domain/format'
import { resolvePlace } from '../domain/places'
import { useDiary } from '../store/DiaryProvider'
import { BTN_PRIMARY, BTN_SECONDARY, INPUT, INPUT_MONO, LABEL } from '../ui/classes'
import { Icon } from '../ui/Icon'
import { Modal, ModalFooter } from '../ui/Modal'

/** First-time setup: name, tradition, place and mala size. Once saved, the profile button opens the full page instead. */
export function ProfileSetupDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { diary, update } = useDiary()
  const p = diary.profile
  const [name, setName] = useState(p.name ?? '')
  const [tradition, setTradition] = useState(p.tradition ?? '')
  const [location, setLocation] = useState(p.location ?? '')
  const [mala, setMala] = useState(String(p.malaSize ?? DEFAULT_MALA))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    const place = await resolvePlace(location)
    setBusy(false)
    if (place === null) {
      setError('Could not find that place. Check the spelling or try the nearest town.')
      return
    }
    update((d) => {
      Object.assign(d.profile, { name: name.trim(), tradition: tradition.trim(), location: place.trim(), malaSize: mala.trim() })
    })
    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Sadhak profile"
      subtitle="Panchangam location & japa defaults."
      leading={
        <span className="w-10 h-10 rounded-full bg-primary-soft text-on-primary-soft inline-flex items-center justify-center shrink-0">
          <Icon name="person" size={22} />
        </span>
      }
    >
      <form onSubmit={(e) => void submit(e)} className="pt-md flex flex-col gap-md">
        <div>
          <label htmlFor="profile-name" className={`${LABEL} block mb-xs`}>
            Name
          </label>
          <input
            id="profile-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Sadhak name"
            className={INPUT}
          />
        </div>
        <div>
          <label htmlFor="profile-tradition" className={`${LABEL} block mb-xs`}>
            Ishta Devata / Tradition
          </label>
          <input
            id="profile-tradition"
            type="text"
            value={tradition}
            onChange={(e) => setTradition(e.target.value)}
            placeholder="e.g. Devi Upasana"
            className={INPUT}
          />
        </div>
        <div className="grid grid-cols-2 gap-md">
          <div>
            <label htmlFor="profile-location" className={`${LABEL} block mb-xs`}>
              Location
            </label>
            <input
              id="profile-location"
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="City for sunrise"
              className={INPUT}
            />
          </div>
          <div>
            <label htmlFor="profile-mala-size" className={`${LABEL} block mb-xs`}>
              Default mala
            </label>
            <input
              id="profile-mala-size"
              type="number"
              min={1}
              value={mala}
              onChange={(e) => setMala(e.target.value)}
              className={INPUT_MONO}
            />
          </div>
        </div>
        <p role="alert" className="font-body text-body-sm text-tertiary min-h-[1em]">
          {error}
        </p>
        <ModalFooter end>
          <button type="button" className={BTN_SECONDARY} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" disabled={busy} className={BTN_PRIMARY}>
            {busy ? 'Checking…' : 'Save profile'}
          </button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
