import type { SupabaseClient } from '@supabase/supabase-js'
import { BACKGROUNDS, supabase } from '../lib/supabase'
import type { Backgrounds } from './runtime'

const SIGNED_FOR = 86400 // links last 24 hours
const REUSE_FOR = 20 * 3600 * 1000 // reuse a link for 20, so the browser can keep the picture in its cache

/** The sadhak's own background artwork, kept in Supabase Storage. */
function create(sb: SupabaseClient): Backgrounds {
  return {
    async sign(path) {
      const key = 'sadhana-diaries:bg:' + path
      try {
        const saved = JSON.parse(localStorage.getItem(key) || 'null') as { url: string; at: number } | null
        if (saved && Date.now() - saved.at < REUSE_FOR) return saved.url
      } catch {
        /* ignore a damaged entry */
      }
      const r = await sb.storage.from(BACKGROUNDS).createSignedUrl(path, SIGNED_FOR)
      const url = r.data?.signedUrl ?? null
      if (url)
        try {
          localStorage.setItem(key, JSON.stringify({ url, at: Date.now() }))
        } catch {
          /* storage full */
        }
      return url
    },
    async upload(dataUrl, userId) {
      const blob = await (await fetch(dataUrl)).blob()
      const path = `${userId}/bg-${Math.random().toString(36).slice(2, 10)}.jpg`
      const up = await sb.storage.from(BACKGROUNDS).upload(path, blob, { contentType: blob.type || 'image/jpeg' })
      if (up.error) throw up.error
      return path
    },
    async remove(path) {
      await sb.storage.from(BACKGROUNDS).remove([path])
    },
  }
}

export const backgrounds: Backgrounds | undefined = supabase ? create(supabase) : undefined
