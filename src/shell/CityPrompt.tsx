import { useState } from 'react'
import { CITY_NAMES, inIndia, resolvePlace, titleCase } from '../domain/places'
import { useDiary } from '../store/DiaryProvider'
import { BTN_PRIMARY, INPUT } from '../ui/classes'
import { Modal } from '../ui/Modal'

/** "Where are you?" — asked once, the first time, so sunrise, sunset and tithi are right for the sadhak's place. */
export function CityPrompt({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { update } = useDiary()
  const [value, setValue] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const save = async () => {
    const typed = value.trim()
    if (!typed) {
      setMessage('Type your town or city.')
      return
    }
    setBusy(true)
    setMessage('Checking…')
    const place = await resolvePlace(typed)
    setBusy(false)
    if (!place) {
      setMessage('Could not find that place. Check the spelling or try the nearest town.')
      return
    }
    update((d) => {
      d.profile.location = place
    })
    onClose()
  }

  const locate = () => {
    setMessage('Finding you…')
    if (!navigator.geolocation) {
      setMessage('Please choose your city below.')
      return
    }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const { latitude: lat, longitude: lng } = p.coords
        if (!inIndia(lat, lng)) {
          setMessage('Timings work only for places in India for now. Choose a city below.')
          return
        }
        setValue(`My location (${lat.toFixed(2)}, ${lng.toFixed(2)})`)
        setMessage('Location found. Press Save.')
      },
      () => setMessage('Location was not shared. Please choose your city below.'),
      { timeout: 10000 },
    )
  }

  return (
    <Modal open={open} onClose={onClose} title="Where are you?" subtitle="For accurate sunrise, sunset and tithi." size="sm">
      <div className="pt-md flex flex-col gap-md">
        <button
          type="button"
          onClick={locate}
          className="w-full h-12 rounded-lg border border-primary text-primary font-label text-label-lg hover:bg-primary-soft"
        >
          Use my current location
        </button>
        <div className="flex items-center gap-md font-body text-body-sm text-on-surface-variant" aria-hidden="true">
          <span className="flex-1 h-px bg-outline-variant" />
          or
          <span className="flex-1 h-px bg-outline-variant" />
        </div>
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          list="sd-cities"
          autoComplete="off"
          aria-label="Your town or city"
          placeholder="Type your town or city"
          className={INPUT}
        />
        <datalist id="sd-cities">
          {CITY_NAMES.map((c) => (
            <option key={c} value={titleCase(c)} />
          ))}
        </datalist>
        <p role="status" className="font-body text-body-sm text-on-surface-variant min-h-[1em]">
          {message}
        </p>
        <button type="button" disabled={busy} onClick={() => void save()} className={`${BTN_PRIMARY} w-full h-12`}>
          Save
        </button>
        <button type="button" onClick={onClose} className="font-label text-label-lg text-on-surface-variant h-10">
          Later
        </button>
      </div>
    </Modal>
  )
}
