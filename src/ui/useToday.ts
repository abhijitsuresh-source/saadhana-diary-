import { useEffect, useState } from 'react'
import { today } from '../domain/dates'

/** Today's date in Indian time, kept current: it moves on at midnight and when the tab comes back to the front. */
export function useToday(): string {
  const [t, setT] = useState(today)
  useEffect(() => {
    const refresh = () => setT(today())
    const id = setInterval(refresh, 60000)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('pageshow', refresh)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('pageshow', refresh)
    }
  }, [])
  return t
}
