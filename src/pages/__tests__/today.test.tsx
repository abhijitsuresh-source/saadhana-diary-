import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { today, longDate } from '../../domain/dates'
import type { Diary } from '../../domain/types'
import { renderWithDiary } from '../../test/harness'
import Today from '../Today'

const t = today()
const diary = (): Partial<Diary> => ({
  profile: { name: 'Test', location: 'Thiruvananthapuram', malaSize: 108 },
  sadhanas: [
    {
      id: 's1',
      name: 'Gayatri Sankalpa',
      kind: 'sankalpa',
      startDate: t,
      practices: [{ id: 'p1', name: 'Gayatri japa', target: 108, unit: 'mala', sitting: 'morning', time: '06:00' }],
    },
    {
      id: 's2',
      name: 'Nitya',
      kind: 'daily',
      startDate: t,
      practices: [
        { id: 'p2', name: 'Hanuman Chalisa', target: 1, unit: 'count', sitting: 'morning', time: '' },
        { id: 'p3', name: 'Om Namah Shivaya', target: 54, unit: 'count', sitting: 'evening', time: '18:30' },
      ],
    },
  ],
})

describe('Today', () => {
  it('shows today’s date, tithi and the practices due, grouped by sitting', async () => {
    await renderWithDiary(<Today />, diary())
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(longDate(t))
    expect(screen.getByText(/Tithi: /)).toBeInTheDocument()
    expect(screen.getByText('0 of 3 practices done')).toBeInTheDocument()
    const morning = screen.getByRole('heading', { name: 'Morning' }).closest('article')!
    expect(within(morning).getByText('Gayatri japa')).toBeInTheDocument()
    expect(within(morning).getByText('Hanuman Chalisa')).toBeInTheDocument()
    expect(within(morning).getByText(/Target 1 mala \(108\) · Sankalpa/)).toBeInTheDocument()
    const evening = screen.getByRole('heading', { name: 'Evening' }).closest('article')!
    expect(within(evening).getByText('Om Namah Shivaya')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Night' })).toBeNull()
  })

  it('ticking a practice logs it and updates the count of done practices', async () => {
    const user = userEvent.setup()
    const { runtime } = await renderWithDiary(<Today />, diary())
    await user.click(screen.getByRole('checkbox', { name: 'Gayatri japa' }))
    expect(screen.getByText('1 of 3 practices done')).toBeInTheDocument()
    expect(runtime.getState().diary.logs[t]?.p1).toMatchObject({ status: 'done', count: 108 })
    expect(screen.getByText(/Completed · 1 mala \(108\)/)).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: 'Gayatri japa' }))
    expect(runtime.getState().diary.logs[t]?.p1).toBeUndefined()
  })

  it('Complete sitting marks every practice in it, and again undoes it', async () => {
    const user = userEvent.setup()
    const { runtime } = await renderWithDiary(<Today />, diary())
    const morning = screen.getByRole('heading', { name: 'Morning' }).closest('article')!
    await user.click(within(morning).getByRole('button', { name: /Complete sitting/ }))
    expect(screen.getByText('2 of 3 practices done')).toBeInTheDocument()
    expect(Object.keys(runtime.getState().diary.logs[t] ?? {}).sort()).toEqual(['p1', 'p2'])
    await user.click(within(morning).getByRole('button', { name: /Sitting done/ }))
    expect(screen.getByText('0 of 3 practices done')).toBeInTheDocument()
  })

  it('Adjust lets you log a different count in counts, and Mark skipped works', async () => {
    const user = userEvent.setup()
    const { runtime } = await renderWithDiary(<Today />, diary())
    await user.click(screen.getByRole('button', { name: /Adjust count, time, or skip Gayatri japa/ }))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Count' }))
    const box = within(dialog).getByLabelText('Count')
    await user.clear(box)
    await user.type(box, '50')
    await user.click(within(dialog).getByRole('button', { name: 'Save' }))
    expect(runtime.getState().diary.logs[t]?.p1).toMatchObject({ status: 'done', count: 50 })
    expect(runtime.getState().diary.sadhanas[0]?.practices[0]?.unit).toBe('count') // the chosen format is remembered
    await user.click(screen.getByRole('button', { name: /Adjust count, time, or skip Gayatri japa/ }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Mark skipped' }))
    expect(screen.getByText('Skipped today')).toBeInTheDocument()
  })

  it('shows a friendly message when nothing is scheduled', async () => {
    await renderWithDiary(<Today />, { profile: { location: 'Kochi' } })
    expect(screen.getByText(/Nothing for today yet/)).toBeInTheDocument()
    expect(screen.getByText('0 of 0 practices done')).toBeInTheDocument()
  })

  it('selecting a date on the calendar shows what is ongoing then', async () => {
    const user = userEvent.setup()
    await renderWithDiary(<Today />, diary())
    expect(screen.getAllByText('Gayatri Sankalpa').length).toBeGreaterThan(0) // in Ongoing for today
    const days = screen.getByRole('group', { name: /\d{4}$/ })
    await user.click(within(days).getAllByRole('button')[0]!)
    expect(screen.getByText('Ongoing')).toBeInTheDocument()
  })
})
