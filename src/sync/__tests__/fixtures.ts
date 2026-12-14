import type { Diary } from '../../domain/types'
import type { PullPayload, Rows } from '../rows'

/** A realistic diary covering every kind of sadhana the app can create. */
export const blob = (): Diary => ({
  since: '2026-11-27',
  profile: {
    name: 'Abhijit',
    age: '34',
    tradition: 'Devi Upasana',
    location: 'Thiruvananthapuram',
    system: 'drik',
    malaSize: '108',
    display: 'mala-bracket',
    bgTransparency: '55',
  },
  sadhanas: [
    {
      id: 'lq1aaaaa000001',
      name: '40-Day Gayatri Sankalpa',
      kind: 'sankalpa',
      startDate: '2026-11-27',
      endDate: '2027-01-05',
      quiet: false,
      note: 'For steadiness',
      practices: [{ id: 'lq1aaaaa100001', name: 'Gayatri japa', target: 108, unit: 'mala', sitting: 'morning', time: '06:00' }],
    },
    {
      id: 'lq1aaaaa000002',
      name: 'Maha Mrityunjaya',
      kind: 'purpose',
      purpose: 'Health of a family member',
      startDate: '2026-11-27',
      totalTarget: 10800,
      quiet: false,
      note: '',
      practices: [{ id: 'lq1aaaaa100002', name: 'Maha Mrityunjaya japa', target: 108, unit: 'mala', sitting: 'morning', time: '07:00' }],
    },
    {
      id: 'lq1aaaaa000003',
      name: 'Margashirsha Gita Parayana',
      kind: 'festival',
      startDate: '2026-11-29',
      endDate: '2026-12-16',
      quiet: true,
      practices: [{ id: 'lq1aaaaa100003', name: 'Gita Parayana', target: 1, unit: 'count', sitting: 'abhijit', time: '12:00' }],
    },
    {
      id: 'lq1aaaaa000004',
      name: 'Nitya',
      kind: 'daily',
      startDate: '2026-11-27',
      quiet: false,
      practices: [
        { id: 'lq1aaaaa100004', name: 'Hanuman Chalisa', target: 1, unit: 'count', sitting: 'morning', time: '06:20' },
        { id: 'lq1aaaaa100005', name: 'Om Namah Shivaya japa', target: 108, unit: 'mala', sitting: 'evening', time: '18:30' },
      ],
    },
    {
      id: 'lq1aaaaa000005',
      name: 'Sunday Satsang Group Japa',
      kind: 'collective',
      group: 'Devi Sangha',
      startDate: '2026-12-13',
      endDate: '2026-12-13',
      quiet: false,
      practices: [{ id: 'lq1aaaaa100006', name: 'Group japa', target: 108, unit: 'mala', sitting: 'morning', time: '07:30' }],
    },
    {
      id: 'lq1aaaaa000006',
      name: 'Ekadashi Vishnu Sahasranama',
      kind: 'tithi',
      tithis: [10, 25],
      startDate: '2026-11-27',
      quiet: false,
      completedOn: '2026-12-01',
      closing: 'Purnahuti done',
      futureField: { keep: 'me' },
      practices: [
        { id: 'lq1aaaaa100007', name: 'Vishnu Sahasranama', target: 1, unit: 'count', sitting: 'morning', time: '', extraThing: 7 },
      ],
    },
  ],
  logs: {
    '2026-12-08': { lq1aaaaa100001: { status: 'done', count: 108, time: '06:05' } },
    '2026-12-09': {
      lq1aaaaa100001: { status: 'done', count: 108, time: '06:05' },
      lq1aaaaa100002: { status: 'done', count: 54, time: '' },
      lq1aaaaa100003: { status: 'skipped', count: 0, time: '' },
      lq1aaaaa100005: { status: 'done', count: 108, time: '18:35', note: 'extra field kept' },
    },
    '2026-12-10': { ghostpractice: { status: 'done', count: 5, time: '' } }, // orphan: must be dropped
  },
  entries: [
    { id: 'lq1bbbbb000001', date: '2026-12-09', mantra: 'Om Namo Narayanaya', count: 216, note: 'Calm' },
    { id: 'lq1bbbbb000002', date: '2026-12-10', mantra: '', note: 'Only a reflection' },
  ],
  times: { '2026-12-09': { morning: '06:45', evening: '18:40' } },
})

/** The same diary as the database would return it. */
export const pullFromRows = (rows: Rows): PullPayload => ({
  profile: rows.profile,
  sadhanas: Object.values(rows.sadhanas),
  practices: Object.values(rows.practices),
  logs: Object.values(rows.logs),
  entries: Object.values(rows.entries),
  times: Object.values(rows.times),
})
