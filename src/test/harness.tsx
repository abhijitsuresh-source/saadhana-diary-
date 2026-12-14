import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { EntryHost } from '../entry/EntryHost'
import { RuntimeContext } from '../store/DiaryProvider'
import { DiaryRuntime, KEYS } from '../store/runtime'
import type { KeyValueStore } from '../store/runtime'
import { DialogProvider } from '../ui/Dialogs'
import type { Diary } from '../domain/types'
import { emptyDiary } from '../domain/types'

export const memoryStore = (): KeyValueStore & { data: Map<string, string> } => {
  const data = new Map<string, string>()
  return { data, get: (k) => data.get(k) ?? null, set: (k, v) => void data.set(k, v), remove: (k) => void data.delete(k) }
}

/** Render a screen against a diary held in memory (no accounts, nothing on the network). */
export async function renderWithDiary(ui: ReactElement, diary: Partial<Diary> = {}, route = '/') {
  const store = memoryStore()
  store.set(KEYS.legacy, JSON.stringify({ ...emptyDiary(), ...diary }))
  const runtime = new DiaryRuntime({ userId: 'local', store })
  await runtime.boot()
  const view = render(
    <MemoryRouter initialEntries={[route]}>
      <DialogProvider>
        <RuntimeContext.Provider value={runtime}>
          <EntryHost>{ui}</EntryHost>
        </RuntimeContext.Provider>
      </DialogProvider>
    </MemoryRouter>,
  )
  return { runtime, store, ...view }
}
