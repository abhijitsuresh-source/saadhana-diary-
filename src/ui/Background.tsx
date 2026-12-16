import { createContext, useContext, useState } from 'react'
import type { Profile } from '../domain/types'

/** The default devotional artwork. Kept in one place so it is easy to host yourself later. */
export const DEFAULT_BACKGROUND =
  'https://lh3.googleusercontent.com/aida/ALJJyrDh60Gh0CCJj5zJjPXEM3FzRBmiUBfIyFOOPyn23pD9L9noDOQBgEuwI3ENSBLoGv8G0pY6Ix_hStsmm4OBzADpxf0FM6mjtPfMOAib8gJ8pWFBqEqeNdiIUHtUGYVgGLbWu6HqoQMXhbELqH3GjuSagE281ddABF-HvEDQc6hUW8PdURKsAGSjBnlFvGMe_QYmmVpX6H1IE9PftN8dDDptHuLeXPd6uacU1EQKbsO98NwFOtVxox34oJs'

/** Lets a screen (the Profile page) preview a different picture or transparency before it is saved. */
export interface BackgroundOverride {
  image?: string
  transparency?: number | string
}
export const BackgroundOverrideContext = createContext<(o: BackgroundOverride | null) => void>(() => {})
export const useBackgroundPreview = (): ((o: BackgroundOverride | null) => void) => useContext(BackgroundOverrideContext)

/** How see-through the artwork is: 0 to 100 from the profile, clamped so text always stays readable. */
export function backgroundOpacity(transparency: number | string | undefined): number {
  const t = Number(transparency)
  return t ? Math.max(0.1, Math.min(0.65, (100 - t) / 100)) : 0.45
}

/**
 * The artwork behind every screen. It lives in the app shell, so it is loaded once and stays put while moving
 * between screens, and it fades in instead of popping in. A picture that fails to load is simply left out.
 */
export function Background({ profile, override }: { profile?: Profile; override?: BackgroundOverride | null }) {
  const url = (override && override.image !== undefined ? override.image : profile?.bgImage) || DEFAULT_BACKGROUND
  const opacity = backgroundOpacity(override?.transparency ?? profile?.bgTransparency)
  const [loaded, setLoaded] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  if (failed === url) return null
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
      <img
        key={url}
        src={url}
        alt=""
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(url)}
        onError={() => setFailed(url)}
        className="w-full h-full object-cover object-center transition-opacity duration-700"
        style={{ opacity: loaded === url ? opacity : 0 }}
      />
    </div>
  )
}
