import type { Profile } from './types'

export const DEFAULT_MALA = 108
export const malaSizeOf = (p: Profile): number => Number(p.malaSize) || DEFAULT_MALA

/** Thousands separators the Indian way: 1,00,000. */
export const num = (n: number): string => n.toLocaleString('en-IN')

const round1 = (n: number) => Math.round(n * 10) / 10

/**
 * How a count reads. Counts stay as numbers; malas read as "1.5 malas" and, when `long`, also show the count
 * unless the sadhak prefers malas only.
 */
export function formatCount(n: number, unit: string, p: Profile, long = false): string {
  if (unit !== 'mala' || !n) return String(n)
  const m = round1(n / malaSizeOf(p))
  return `${m} ${m === 1 ? 'mala' : 'malas'}` + (long && p.display !== 'mala-only' ? ` (${n})` : '')
}

/** Convert what a person typed (in malas or counts) to counts, which is what the diary stores. */
export const toCounts = (value: string | number, unit: string, malaSize: number): number =>
  Math.max(0, Math.round((typeof value === 'number' ? value : parseFloat(value) || 0) * (unit === 'mala' ? malaSize : 1)))

/** Convert counts to the number to show in a box (malas to two decimals). */
export const fromCounts = (count: number, unit: string, malaSize: number): number | '' =>
  !count ? '' : unit === 'mala' ? Math.round((count / malaSize) * 100) / 100 : count

/** "= 108000 counts (1 mala = 108)" or "= 1000 malas". */
export function conversionHint(count: number, unit: string, malaSize: number): string {
  if (!count) return ''
  return unit === 'mala' ? `= ${count} counts (1 mala = ${malaSize})` : `= ${round1(count / malaSize)} malas`
}
