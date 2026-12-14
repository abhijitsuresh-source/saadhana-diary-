import type { ISODate } from './types'
import { coordsFor } from './places'

/* Only the part of the library we use is imported (not its horoscope and matching code), to keep the file small. */
type Calc = typeof import('@ishubhamx/panchangam-js/dist/core/panchangam')
type Astro = typeof import('astronomy-engine')
let lib: { calc: Calc; astro: Astro } | null = null

/**
 * The astronomy library is big, so it loads as its own file, in parallel with sign-in and the diary.
 * Call (and await) this once before asking for any day's timings.
 */
export async function loadPanchang(): Promise<void> {
  if (!lib) hydrate()
  lib ??= await Promise.all([import('@ishubhamx/panchangam-js/dist/core/panchangam'), import('astronomy-engine')]).then(
    ([calc, astro]) => ({ calc, astro }),
  )
}

export interface Span {
  start: Date
  end: Date
}
export interface DayInfo {
  /** 0-29: Shukla Pratipada ... Purnima (14), Krishna Pratipada ... Amavasya (29) */
  tithi: number
  tithiEnds: Date | null
  sunrise: Date | null
  sunset: Date | null
  masa: string
  paksha: string
  brahma: Span | null
  abhijit: Span | null
}

const cache = new Map<string, DayInfo>()

/* Timings never change for a given place and date, so remember them on this device: the next visit skips the maths. */
const STORE_KEY = 'sadhana-diaries:panchang:v1'
const KEEP = 500
type Stored = Record<
  string,
  Omit<DayInfo, 'tithiEnds' | 'sunrise' | 'sunset' | 'brahma' | 'abhijit'> & {
    tithiEnds: string | null
    sunrise: string | null
    sunset: string | null
    brahma: [string, string] | null
    abhijit: [string, string] | null
  }
>
const iso = (d: Date | null): string | null => (d ? d.toISOString() : null)
const span = (v: Span | null): [string, string] | null => (v ? [v.start.toISOString(), v.end.toISOString()] : null)
const unspan = (v: [string, string] | null): Span | null => (v ? { start: new Date(v[0]), end: new Date(v[1]) } : null)
const date = (v: string | null): Date | null => (v ? new Date(v) : null)
let saveTimer: ReturnType<typeof setTimeout> | undefined

function hydrate(): void {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}') as Stored
    for (const [k, v] of Object.entries(raw)) {
      cache.set(k, {
        tithi: v.tithi,
        masa: v.masa,
        paksha: v.paksha,
        tithiEnds: date(v.tithiEnds),
        sunrise: date(v.sunrise),
        sunset: date(v.sunset),
        brahma: unspan(v.brahma),
        abhijit: unspan(v.abhijit),
      })
    }
  } catch {
    /* a damaged or missing copy just means recalculating */
  }
}
function scheduleSave(): void {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    try {
      const out: Stored = {}
      for (const [k, v] of [...cache].slice(-KEEP)) {
        out[k] = {
          tithi: v.tithi,
          masa: v.masa,
          paksha: v.paksha,
          tithiEnds: iso(v.tithiEnds),
          sunrise: iso(v.sunrise),
          sunset: iso(v.sunset),
          brahma: span(v.brahma),
          abhijit: span(v.abhijit),
        }
      }
      localStorage.setItem(STORE_KEY, JSON.stringify(out))
    } catch {
      /* storage full or blocked: not important */
    }
  }, 1500)
}

/** Sunrise, sunset, tithi and muhurtas for a date and place (as saved in the profile). */
export function dayInfo(date: ISODate, location: string | undefined): DayInfo {
  if (!lib) throw new Error('loadPanchang() must finish before dayInfo() is used')
  const [lat, lng] = coordsFor(location)
  const key = `${lat},${lng},${date}`
  const hit = cache.get(key)
  if (hit) return hit
  const p = lib.calc.getPanchangam(new Date(date + 'T06:00:00+05:30'), new lib.astro.Observer(lat, lng, 0), { timezoneOffset: 330 })
  const info: DayInfo = {
    tithi: p.tithi,
    tithiEnds: p.tithiEndTime,
    sunrise: p.sunrise,
    sunset: p.sunset,
    masa: p.masa.name,
    paksha: p.paksha,
    brahma: p.brahmaMuhurta,
    abhijit: p.abhijitMuhurta,
  }
  cache.set(key, info)
  scheduleSave()
  return info
}

/** The 48 minutes around the middle of the night (Nishita), between this sunset and the next sunrise. */
export function nishita(date: ISODate, nextDate: ISODate, location: string | undefined): Span | null {
  const set = dayInfo(date, location).sunset
  const rise = dayInfo(nextDate, location).sunrise
  if (!set || !rise) return null
  const mid = (set.getTime() + rise.getTime()) / 2
  return { start: new Date(mid - 24 * 60000), end: new Date(mid + 24 * 60000) }
}

export const spanText = (s: Span | null | undefined, fmt: (d: Date) => string): string => (s ? `${fmt(s.start)} – ${fmt(s.end)}` : '')
