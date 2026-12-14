/**
 * The diary as the app works with it. One plain object per person.
 *
 * Fields the app does not know about yet are allowed (the index signatures) and are
 * preserved when saving, so a newer version of the app never loses data written by
 * an older or newer one.
 */
export type ISODate = string // 'YYYY-MM-DD'
type Unknown = Record<string, unknown>

export interface Profile extends Unknown {
  name?: string
  age?: number | string
  tradition?: string
  location?: string
  system?: string
  malaSize?: number | string
  display?: string
  bgImage?: string
  bgPath?: string
  bgTransparency?: number | string
}

export interface Practice extends Unknown {
  id: string
  name: string
  target: number
  unit: string // 'mala' | 'count'
  sitting: string
  time: string
}

export interface Sadhana extends Unknown {
  id: string
  name: string
  kind: string // 'daily' | 'sankalpa' | 'purpose' | 'festival' | 'collective' | 'tithi'
  startDate: ISODate
  endDate?: ISODate
  quiet?: boolean
  note?: string
  purpose?: string
  group?: string
  tithis?: number[]
  totalTarget?: number
  completedOn?: ISODate
  autoDone?: boolean
  closing?: string
  practices: Practice[]
}

/** What was done for one practice on one day. */
export interface DayLog extends Unknown {
  status: string // 'done' | 'skipped'
  count: number
  time: string
}

export interface JapaEntry extends Unknown {
  id: string
  date: ISODate
  mantra?: string
  count?: number
  note?: string
}

export interface Diary {
  since?: ISODate
  profile: Profile
  sadhanas: Sadhana[]
  /** date -> practice id -> log */
  logs: Record<ISODate, Record<string, DayLog>>
  entries: JapaEntry[]
  /** date -> sitting -> 'HH:MM' */
  times: Record<ISODate, Record<string, string>>
}

export const emptyDiary = (): Diary => ({ sadhanas: [], logs: {}, entries: [], times: {}, profile: {} })
