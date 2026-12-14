import { useCallback, useEffect, useRef, useState } from 'react'

interface Recognition {
  lang: string
  continuous: boolean
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
}
type Ctor = new () => Recognition

const ctor = (): Ctor | undefined => {
  const w = window as unknown as { SpeechRecognition?: Ctor; webkitSpeechRecognition?: Ctor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

/** Speech to text in English, using the browser's own service. Final phrases are passed to `onText`. */
export function useDictation(onText: (text: string) => void) {
  const rec = useRef<Recognition | null>(null)
  const callback = useRef(onText)
  useEffect(() => {
    callback.current = onText
  })
  const [listening, setListening] = useState(false)
  const [hint, setHint] = useState('')

  const stop = useCallback(() => {
    rec.current?.stop()
  }, [])
  const start = useCallback(() => {
    const Rec = ctor()
    if (!Rec) {
      setHint('Dictation is not available in this browser. Please type.')
      return
    }
    const r = new Rec()
    r.lang = 'en-IN'
    r.continuous = true
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]
        if (res?.isFinal) callback.current(res[0].transcript.trim())
      }
    }
    r.onerror = (e) => {
      if (e.error !== 'aborted') setHint('Could not hear you. Check microphone permission, or type.')
    }
    r.onend = () => {
      rec.current = null
      setListening(false)
    }
    rec.current = r
    setHint('Listening. Your browser may send audio to its speech service.')
    setListening(true)
    try {
      r.start()
    } catch {
      setHint('Could not start dictation. Please type.')
      setListening(false)
      rec.current = null
    }
  }, [])
  const toggle = useCallback(() => (rec.current ? stop() : start()), [start, stop])

  useEffect(
    () => () => {
      rec.current?.stop()
    },
    [],
  )
  return { listening, hint, start, stop, toggle, supported: !!ctor() }
}

/** Add dictated text after what is already there. */
export const appendText = (current: string, added: string): string => (current + ' ' + added).trim()
