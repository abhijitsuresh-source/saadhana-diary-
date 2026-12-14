import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { addDays, today } from '../../domain/dates'
import type { Diary } from '../../domain/types'
import { renderWithDiary } from '../../test/harness'
import Dates from '../Dates'
import History from '../History'
import Profile from '../Profile'
import Sankalpas from '../Sankalpas'

const t = today()
const practice = (id: string, name: string, target = 108) => ({ id, name, target, unit: 'mala', sitting: 'morning', time: '06:00' })
const diary = (): Partial<Diary> => ({
  profile: { name: 'Test', location: 'Thiruvananthapuram', malaSize: 108 },
  sadhanas: [
    {
      id: 'a',
      name: 'Gayatri Sankalpa',
      kind: 'sankalpa',
      startDate: addDays(t, -3),
      endDate: addDays(t, 36),
      totalTarget: 10800,
      practices: [practice('pa', 'Gayatri japa')],
    },
    {
      id: 'b',
      name: 'Satsang Japa',
      kind: 'collective',
      group: 'Devi Sangha',
      startDate: addDays(t, 5),
      practices: [practice('pb', 'Group japa')],
    },
    {
      id: 'c',
      name: 'Old Vow',
      kind: 'sankalpa',
      startDate: addDays(t, -30),
      endDate: addDays(t, -20),
      practices: [practice('pc', 'Old japa')],
    },
  ],
  logs: { [addDays(t, -1)]: { pa: { status: 'done', count: 216, time: '06:10' } } },
  entries: [{ id: 'e1', date: addDays(t, -1), mantra: 'Om Namo Narayanaya', count: 216, note: 'Calm' }],
})

describe('Sankalpas', () => {
  it('groups sadhanas into ongoing, upcoming and completed with counts on the tabs', async () => {
    await renderWithDiary(<Sankalpas />, diary())
    expect(screen.getByRole('tab', { name: 'All (3)' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Ongoing (1)' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Upcoming (1)' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Completed (1)' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Gayatri Sankalpa' })).toBeInTheDocument()
    expect(screen.getByText(/216 \/ 10,800 japa · 10,584 remaining/)).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: /Gayatri Sankalpa progress/ })).toHaveAttribute('aria-valuenow', '2')
    expect(screen.getByText('In 5 days')).toBeInTheDocument()
  })

  it('filters by tab', async () => {
    const user = userEvent.setup()
    await renderWithDiary(<Sankalpas />, diary())
    await user.click(screen.getByRole('tab', { name: 'Upcoming (1)' }))
    expect(screen.getByRole('heading', { name: 'Satsang Japa' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Gayatri Sankalpa' })).toBeNull()
  })

  it('completing asks for a closing note and moves it to Completed', async () => {
    const user = userEvent.setup()
    const { runtime } = await renderWithDiary(<Sankalpas />, diary())
    await user.click(screen.getByRole('button', { name: 'Complete' }))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText('Closing note (optional)'), 'Purnahuti done')
    await user.click(within(dialog).getByRole('button', { name: 'Complete' }))
    const s = runtime.getState().diary.sadhanas.find((x) => x.id === 'a')!
    expect(s).toMatchObject({ completedOn: t, closing: 'Purnahuti done' })
    expect(screen.getByRole('tab', { name: 'Completed (2)' })).toBeInTheDocument()
  })

  it('cancelling the closing note changes nothing', async () => {
    const user = userEvent.setup()
    const { runtime } = await renderWithDiary(<Sankalpas />, diary())
    await user.click(screen.getByRole('button', { name: 'Complete' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }))
    expect(runtime.getState().diary.sadhanas.find((x) => x.id === 'a')?.completedOn).toBeUndefined()
  })

  it('removing asks first, then deletes the sadhana and its logs', async () => {
    const user = userEvent.setup()
    const { runtime } = await renderWithDiary(<Sankalpas />, diary())
    const card = screen.getByRole('heading', { name: 'Gayatri Sankalpa' }).closest('article')!
    await user.click(within(card).getByRole('button', { name: 'Remove' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove' }))
    const d = runtime.getState().diary
    expect(d.sadhanas.map((s) => s.id)).toEqual(['b', 'c'])
    expect(Object.values(d.logs).some((day) => 'pa' in day)).toBe(false)
  })

  it('Skip quietly toggles for festival and collective sadhanas', async () => {
    const user = userEvent.setup()
    const { runtime } = await renderWithDiary(<Sankalpas />, diary())
    await user.click(screen.getByRole('tab', { name: 'Upcoming (1)' }))
    await user.click(screen.getByRole('button', { name: 'Skip quietly' }))
    expect(runtime.getState().diary.sadhanas.find((s) => s.id === 'b')?.quiet).toBe(true)
    expect(screen.getByRole('button', { name: 'Skipped quietly' })).toBeInTheDocument()
  })

  it('Edit opens the entry form filled in', async () => {
    const user = userEvent.setup()
    await renderWithDiary(<Sankalpas />, diary())
    const card = screen.getByRole('heading', { name: 'Gayatri Sankalpa' }).closest('article')!
    await user.click(within(card).getByRole('button', { name: 'Edit' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: 'Edit' })).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Practice or mantra')).toHaveValue('Gayatri japa')
    expect(within(dialog).getByLabelText('Total japa target (optional)')).toHaveValue(10800)
  })
})

describe('Dates', () => {
  it('shows the five daily muhurta windows and the month', async () => {
    await renderWithDiary(<Dates />, diary())
    for (const name of ['Brahma Muhurta', 'Pratah Sandhya (Sunrise)', 'Abhijit Muhurta', 'Sayam Sandhya (Sunset)', 'Nishita Muhurta']) {
      expect(screen.getByText(name)).toBeInTheDocument()
    }
    expect(screen.getAllByText(/Sunrise \d+:\d\d (AM|PM)/).length).toBeGreaterThan(0)
  })
  it('lists upcoming sadhanas, and Skip works on a collective one', async () => {
    const user = userEvent.setup()
    const { runtime } = await renderWithDiary(<Dates />, diary())
    expect(screen.getByText('Satsang Japa')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Skip' }))
    expect(runtime.getState().diary.sadhanas.find((s) => s.id === 'b')?.quiet).toBe(true)
    expect(screen.getByRole('button', { name: 'Skipped' })).toBeInTheDocument()
  })
  it('moves between months', async () => {
    const user = userEvent.setup()
    await renderWithDiary(<Dates />, diary())
    await user.click(screen.getByRole('button', { name: 'Next month' }))
    expect(screen.getAllByRole('group').some((g) => g.getAttribute('aria-label')?.includes(addDays(t, 31).slice(0, 4)))).toBe(true)
  })
})

describe('History', () => {
  it('shows today’s log and lets a missed practice be filled in', async () => {
    const user = userEvent.setup()
    const { runtime } = await renderWithDiary(<History />, diary())
    expect(screen.getByText(/0 of 1 practices completed/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Mark done' }))
    expect(runtime.getState().diary.logs[t]?.pa).toMatchObject({ status: 'done', count: 108 })
    expect(screen.getByText(/1 of 1 practices completed/)).toBeInTheDocument()
  })
  it('analysis shows japa totals by mantra and by practice', async () => {
    await renderWithDiary(<History />, diary())
    const card = screen.getByText('Total japa count by mantra').closest('article')!
    expect(within(card).getByText('Gayatri japa')).toBeInTheDocument()
    expect(within(card).getByText('Om Namo Narayanaya')).toBeInTheDocument()
    expect(within(card).getByText('432 total')).toBeInTheDocument()
    expect(screen.getByText('Sadhanas by deity')).toBeInTheDocument()
  })
})

describe('Profile', () => {
  it('saves changes and shows the days since starting', async () => {
    const user = userEvent.setup()
    const { runtime } = await renderWithDiary(<Profile />, { ...diary(), since: addDays(t, -9) })
    expect(screen.getByText(/10 days · Since/)).toBeInTheDocument()
    const name = screen.getByLabelText('Name')
    await user.clear(name)
    await user.type(name, 'Abhijit')
    await user.selectOptions(screen.getByLabelText('Count display format'), 'mala-bracket')
    await user.click(screen.getByRole('button', { name: 'Save profile' }))
    expect(await screen.findByText('Profile preferences saved.')).toBeInTheDocument()
    expect(runtime.getState().diary.profile).toMatchObject({ name: 'Abhijit', display: 'mala-bracket', location: 'Thiruvananthapuram' })
  })
  it('does not offer account actions without accounts (local mode)', async () => {
    await renderWithDiary(<Profile />, diary())
    expect(screen.queryByText('Delete account')).toBeNull()
  })
})
