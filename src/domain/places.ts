/** Latitude and longitude. */
export type Coords = readonly [number, number]

const CITIES: Record<string, Coords> = {
  'new delhi': [28.6139, 77.209],
  delhi: [28.6139, 77.209],
  dehradun: [30.3165, 78.0322],
  haridwar: [29.9457, 78.1642],
  varanasi: [25.3176, 82.9739],
  mumbai: [19.076, 72.8777],
  pune: [18.5204, 73.8567],
  bengaluru: [12.9716, 77.5946],
  chennai: [13.0827, 80.2707],
  hyderabad: [17.385, 78.4867],
  kolkata: [22.5726, 88.3639],
  thiruvananthapuram: [8.5241, 76.9366],
  trivandrum: [8.5241, 76.9366],
  kochi: [9.9312, 76.2673],
}

/** Cities offered in the "where are you?" list (aliases left out). */
export const CITY_NAMES: string[] = Object.keys(CITIES)
  .filter((c) => c !== 'delhi' && c !== 'trivandrum')
  .sort()

export const titleCase = (s: string): string => s.replace(/\b\w/g, (x) => x.toUpperCase())

/** A place outside the list is saved as "Name (lat, lng)". */
const PLACE = /\((-?\d+(?:\.\d+)?), (-?\d+(?:\.\d+)?)\)$/

/** Where timings are calculated for. Anything unrecognised falls back to New Delhi. */
export function coordsFor(location: string | undefined): Coords {
  const full = (location ?? '').trim()
  const m = full.match(PLACE)
  if (m) return [Number(m[1]), Number(m[2])]
  return CITIES[full.split(',')[0]!.trim().toLowerCase()] ?? CITIES['new delhi']!
}

/** True if the text is empty, a saved place, or a city we already know. */
export const knowsPlace = (v: string): boolean => !v.trim() || PLACE.test(v.trim()) || !!CITIES[v.split(',')[0]!.trim().toLowerCase()]

/** Look up an Indian place by name. Returns "Name (lat, lng)", or null if not found. */
export async function lookupPlace(name: string): Promise<string | null> {
  try {
    const url =
      'https://geocoding-api.open-meteo.com/v1/search?count=1&countryCode=IN&name=' + encodeURIComponent(name.split(',')[0]!.trim())
    const body = (await (await fetch(url)).json()) as { results?: { name: string; latitude: number; longitude: number }[] }
    const hit = body.results?.[0]
    return hit ? `${hit.name} (${hit.latitude.toFixed(2)}, ${hit.longitude.toFixed(2)})` : null
  } catch {
    return null
  }
}

/** Is this position inside India (roughly)? Timings only work there for now. */
export const inIndia = (lat: number, lng: number): boolean => lat >= 6 && lat <= 37 && lng >= 68 && lng <= 98

/** Turn what was typed into a place we can calculate for: a known city as typed, or a looked-up "Name (lat, lng)". */
export async function resolvePlace(input: string): Promise<string | null> {
  return knowsPlace(input) ? input : lookupPlace(input)
}
