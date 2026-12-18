import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { between, clock, dayMonthYear, today as todayIST } from '../domain/dates'
import { resolvePlace } from '../domain/places'
import { dayInfo, spanText } from '../domain/panchang'
import { useDiary } from '../store/DiaryProvider'
import { BTN_PRIMARY, BTN_SECONDARY, CARD, HINT, INPUT, INPUT_MONO, LABEL } from '../ui/classes'
import { DEFAULT_BACKGROUND, backgroundOpacity, useBackgroundPreview } from '../ui/Background'
import { Icon } from '../ui/Icon'
import { AccountCard } from './profile/AccountCard'
import { PrivacyCard } from './profile/PrivacyCard'

/** Shrink a chosen picture to at most 1400 pixels wide, as a JPEG, so uploads stay small. */
function shrinkImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const k = Math.min(1, 1400 / img.width)
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * k)
      c.height = Math.round(img.height * k)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      resolve(c.toDataURL('image/jpeg', 0.75))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('unreadable'))
    }
    img.src = url
  })
}

export default function Profile() {
  const { diary, update } = useDiary()
  const preview = useBackgroundPreview()
  const p = diary.profile
  const today = todayIST()

  const [f, setF] = useState({
    name: String(p.name ?? ''),
    age: String(p.age ?? ''),
    tradition: String(p.tradition ?? ''),
    location: String(p.location ?? ''),
    system: String(p.system || 'drik'),
    malaSize: String(p.malaSize ?? '108'),
    display: String(p.display || 'mala-bracket'),
  })
  const [image, setImage] = useState<string | undefined>(undefined) // undefined = not touched, '' = cleared on purpose
  const [transparency, setTransparency] = useState(Number(p.bgTransparency) || 55)
  const [fileNote, setFileNote] = useState('Transparency is automatically increased so text stays readable.')
  const [message, setMessage] = useState('')
  const [bad, setBad] = useState(false)
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }))

  /* The page behind updates as the slider moves; leaving the page without saving puts it back. */
  useEffect(() => {
    preview({ image, transparency })
    return () => preview(null)
  }, [image, transparency, preview])

  const choose = async (file: File | undefined) => {
    if (!file) return
    try {
      setImage(await shrinkImage(file))
      setTransparency((t) => Math.max(60, t))
      setFileNote(`Selected: ${file.name}. Save profile to keep it.`)
    } catch {
      setFileNote('This picture type cannot be read. Please choose a JPG or PNG.')
    }
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setBad(false)
    setMessage('')
    const place = await resolvePlace(f.location)
    setBusy(false)
    if (place === null) {
      setBad(true)
      setMessage('Could not find that place. Check the spelling or try the nearest town.')
      return
    }
    update((d) => {
      Object.assign(d.profile, {
        name: f.name.trim(),
        age: f.age.trim(),
        tradition: f.tradition.trim(),
        location: place.trim(),
        system: f.system,
        malaSize: f.malaSize.trim(),
        display: f.display,
        bgTransparency: String(transparency),
      })
      if (image !== undefined) d.profile.bgImage = image
    })
    setF((x) => ({ ...x, location: place }))
    setMessage('Profile preferences saved.')
  }

  const since = diary.since || today
  const day = dayInfo(today, p.location)
  const previewOpacity = backgroundOpacity(transparency)

  return (
    <main className="relative z-10 flex-1 max-w-4xl w-full mx-auto px-xl py-xl flex flex-col gap-xl">
      <section className="flex flex-wrap items-center justify-between gap-md pb-lg border-b border-outline-variant">
        <div className="flex items-center gap-lg">
          <span className="w-14 h-14 rounded-full bg-primary-soft border border-primary text-on-primary-soft inline-flex items-center justify-center shrink-0">
            <Icon name="person" size={28} />
          </span>
          <div>
            <h1 className="font-headline text-display-lg text-on-surface text-balance">Sadhak Profile</h1>
            <p className="font-body text-body-md text-on-surface mt-xs">
              Personal details, panchangam location for muhurtam timings, and japa defaults.
            </p>
          </div>
        </div>
      </section>

      <form id="profile-form" onSubmit={(e) => void save(e)} className="flex flex-col gap-lg">
        <article className={CARD}>
          <h2 className="font-title text-title-md text-on-surface pb-sm border-b border-outline-variant">Personal &amp; Upasana</h2>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-md">
            <div className="sm:col-span-5">
              <label htmlFor="prof-name" className={`${LABEL} block mb-xs`}>
                Name
              </label>
              <input id="prof-name" type="text" value={f.name} onChange={set('name')} placeholder="Sadhak name" className={INPUT} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="prof-age" className={`${LABEL} block mb-xs`}>
                Age
              </label>
              <input
                id="prof-age"
                type="number"
                min={1}
                max={120}
                value={f.age}
                onChange={set('age')}
                placeholder="e.g. 34"
                className={INPUT_MONO}
              />
            </div>
            <div className="sm:col-span-5">
              <label htmlFor="prof-ishta" className={`${LABEL} block mb-xs`}>
                Ishta Devata / Tradition
              </label>
              <input
                id="prof-ishta"
                type="text"
                value={f.tradition}
                onChange={set('tradition')}
                placeholder="e.g. Devi Upasana"
                className={INPUT}
              />
            </div>
          </div>
          <div className="bg-surface-container-low rounded p-md flex flex-wrap items-center justify-between gap-md">
            <span className={HINT}>Days with Saadhana Diary</span>
            <span className="font-mono text-mono-md text-on-surface tabular-nums">
              {between(since, today) + 1} days · Since {dayMonthYear(since)}
            </span>
          </div>
        </article>

        <article className={CARD}>
          <h2 className="font-title text-title-md text-on-surface pb-sm border-b border-outline-variant">
            Panchangam &amp; Muhurta Location
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <div>
              <label htmlFor="prof-city" className={`${LABEL} block mb-xs`}>
                City / Coordinates
              </label>
              <input
                id="prof-city"
                type="text"
                value={f.location}
                onChange={set('location')}
                placeholder="e.g. Varanasi, India"
                className={INPUT}
              />
            </div>
            <div>
              <label htmlFor="prof-sampradaya" className={`${LABEL} block mb-xs`}>
                Panchangam system
              </label>
              <select id="prof-sampradaya" value={f.system} onChange={set('system')} className={INPUT}>
                <option value="drik">Drik Panchangam (Sunrise-based)</option>
                <option value="amanta">Amanta Lunar Month</option>
                <option value="purnimanta">Purnimanta Lunar Month</option>
              </select>
            </div>
          </div>
          <div className="bg-surface-container-low rounded p-md flex flex-wrap items-center justify-between gap-md">
            <span className={HINT}>Today’s derived timings</span>
            <span className="font-mono text-mono-md text-secondary tabular-nums">
              Sunrise {clock(day.sunrise)} · Abhijit {spanText(day.abhijit, clock)} · Sunset {clock(day.sunset)}
            </span>
          </div>
        </article>

        <article className={CARD}>
          <h2 className="font-title text-title-md text-on-surface pb-sm border-b border-outline-variant">Japa &amp; Diary Preferences</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <div>
              <label htmlFor="prof-mala" className={`${LABEL} block mb-xs`}>
                Default mala bead count
              </label>
              <input id="prof-mala" type="number" min={1} value={f.malaSize} onChange={set('malaSize')} className={INPUT_MONO} />
            </div>
            <div>
              <label htmlFor="prof-display" className={`${LABEL} block mb-xs`}>
                Count display format
              </label>
              <select id="prof-display" value={f.display} onChange={set('display')} className={INPUT}>
                <option value="mala-only">Show in malas (e.g. 1 mala)</option>
                <option value="mala-bracket">Show malas &amp; count (e.g. 1 mala (108))</option>
              </select>
            </div>
          </div>
        </article>

        <article className={CARD}>
          <div className="flex items-baseline justify-between gap-sm pb-sm border-b border-outline-variant">
            <h2 className="font-title text-title-md text-on-surface">Background Artwork</h2>
            <button
              type="button"
              className="font-body text-body-sm text-primary hover:underline"
              onClick={() => {
                setImage('')
                setTransparency(55)
                setFileNote('Default artwork. Save profile to keep it.')
              }}
            >
              Reset to default
            </button>
          </div>
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-md">
            <img
              src={(image === undefined ? p.bgImage : image) || DEFAULT_BACKGROUND}
              alt="Current background artwork"
              referrerPolicy="no-referrer"
              style={{ opacity: previewOpacity }}
              className="w-20 h-20 rounded border border-outline-variant object-cover shrink-0 bg-surface"
            />
            <div className="flex-1 min-w-0 flex flex-col gap-xs">
              <label
                htmlFor="prof-bg-upload"
                className="inline-flex items-center gap-xs px-md py-sm rounded bg-surface-container-low border border-outline-variant text-on-surface hover:bg-surface-container cursor-pointer w-fit transition-colors"
              >
                <Icon name="upload" />
                <span className="font-label text-label-lg">Choose background image</span>
              </label>
              <input
                id="prof-bg-upload"
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => void choose(e.target.files?.[0])}
              />
              <p className={HINT}>{fileNote}</p>
            </div>
          </div>
          <div className="pt-sm border-t border-outline-variant flex flex-col gap-xs">
            <div className="flex items-center justify-between gap-sm">
              <label htmlFor="prof-bg-transparency" className={LABEL}>
                Background transparency
              </label>
              <span className="font-mono text-mono-md text-on-surface tabular-nums">{transparency}% transparent</span>
            </div>
            <input
              id="prof-bg-transparency"
              type="range"
              min={35}
              max={90}
              value={transparency}
              onChange={(e) => setTransparency(Number(e.target.value))}
              className="w-full accent-primary"
            />
            <div className="flex items-center justify-between text-on-surface-variant font-body text-body-sm">
              <span>More visible (35%)</span>
              <span>Subtle (90%)</span>
            </div>
          </div>
        </article>
      </form>

      <PrivacyCard />

      <AccountCard />

      <div className="flex items-center justify-between gap-md">
        <span role="status" className={`font-body text-body-sm ${bad ? 'text-tertiary' : 'text-primary'}`}>
          {message}
        </span>
        <div className="flex items-center gap-sm ml-auto">
          <Link to="/" className={BTN_SECONDARY}>
            Back to Today
          </Link>
          <button type="submit" form="profile-form" disabled={busy} className={BTN_PRIMARY}>
            {busy ? 'Checking…' : 'Save profile'}
          </button>
        </div>
      </div>
    </main>
  )
}
