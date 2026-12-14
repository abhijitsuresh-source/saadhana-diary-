import { describe, expect, it } from 'vitest'

const sources = import.meta.glob<string>(['/src/**/*.ts', '/src/**/*.tsx', '!/src/**/*.test.ts', '!/src/**/*.test.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
})

/**
 * Our spacing tokens are called xs, sm, md, lg, xl and 2xl. In Tailwind 4 a width class with one of those
 * names (max-w-md) picks up our small spacing value (12px) instead of the usual box size (28rem), which
 * squeezes dialogs and cards to a thin strip. Use an explicit width such as max-w-[28rem] instead.
 */
describe('design tokens', () => {
  it('no width or size class borrows a spacing token name', () => {
    const bad = /\b(max-w|min-w|w|h|min-h|max-h|size|basis)-(xs|sm|md|lg|xl|2xl)\b/
    expect(Object.keys(sources).length).toBeGreaterThan(20)
    expect(
      Object.entries(sources)
        .filter(([, text]) => bad.test(text))
        .map(([file]) => file),
    ).toEqual([])
  })
})
