import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { addDays, today } from '../../domain/dates'
import { renderWithDiary } from '../../test/harness'
import { useEntry } from '../EntryHost'

const t = today()
function Open() {
  const entry = useEntry()
  return <button onClick={() => entry.open()}>New entry</button>
}
const open = async () => {
  const user = userEvent.setup()
  const view = await renderWithDiary(<Open />, { profile: { name: 'T', location: 'Kochi', malaSize: 108 } })
  await user.click(screen.getByRole('button', { name: 'New entry' }))
  return { user, ...view }
}

describe('New entry', () => {
  it('offers the three kinds of entry', async () => {
    await open()
    const dialog = screen.getByRole('dialog')
    for (const n of ['New sankalpa', 'New sadhana', 'Random japa entry']) expect(within(dialog).getByText(n)).toBeInTheDocument()
  })

  it('saves a random japa entry', async () => {
    const { user, runtime } = await open()
    await user.click(screen.getByText('Random japa entry'))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Mala' }))
    await user.type(within(dialog).getByLabelText('Japa count (optional)'), '2')
    await user.type(within(dialog).getByLabelText('Mantra chanted or recited (optional)'), 'Om Namah Shivaya')
    await user.click(within(dialog).getByRole('button', { name: 'Save entry' }))
    expect(runtime.getState().diary.entries).toEqual([expect.objectContaining({ date: t, count: 216, mantra: 'Om Namah Shivaya' })])
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('ignores an empty random japa entry', async () => {
    const { user, runtime } = await open()
    await user.click(screen.getByText('Random japa entry'))
    await user.click(screen.getByRole('button', { name: 'Save entry' }))
    expect(runtime.getState().diary.entries).toHaveLength(0)
  })

  it('creates a sankalpa whose total is given in malas', async () => {
    const { user, runtime } = await open()
    await user.click(screen.getByText('New sankalpa'))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText('Practice or mantra'), 'Gayatri japa')
    const total = within(dialog).getByLabelText('Total japa target (optional)')
    const unit = within(total.closest('div')!.parentElement!).getByRole('button', { name: 'Mala' })
    await user.click(unit)
    await user.type(total, '1000')
    expect(within(dialog).getByText('= 108000 counts (1 mala = 108)')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Save entry' }))
    const s = runtime.getState().diary.sadhanas[0]!
    expect(s).toMatchObject({ kind: 'sankalpa', name: 'Gayatri japa', totalTarget: 108000, startDate: t, quiet: true })
    expect(s.endDate).toBeUndefined() // a count-based sankalpa ends when the count is reached, not on a date
    expect(s.practices[0]).toMatchObject({ target: 108, unit: 'mala', sitting: 'morning', time: '06:00' })
  })

  it('a fixed-length sankalpa defaults to 40 days', async () => {
    const { user, runtime } = await open()
    await user.click(screen.getByText('New sankalpa'))
    await user.type(screen.getByLabelText('Practice or mantra'), 'Hanuman Chalisa')
    await user.click(screen.getByRole('button', { name: 'Save entry' }))
    expect(runtime.getState().diary.sadhanas[0]?.endDate).toBe(addDays(t, 39))
  })

  it('explains what is missing instead of saving', async () => {
    const { user, runtime } = await open()
    await user.click(screen.getByText('New sadhana'))
    await user.click(screen.getByRole('button', { name: 'Save entry' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Add the practice and its target.')
    expect(runtime.getState().diary.sadhanas).toHaveLength(0)
  })

  it('a tithi sankalpa needs at least one tithi', async () => {
    const { user, runtime } = await open()
    await user.click(screen.getByText('New sankalpa'))
    await user.click(screen.getByRole('button', { name: /Special tithi/ }))
    await user.type(screen.getByLabelText('Practice or mantra'), 'Vishnu Sahasranama')
    await user.click(screen.getByRole('button', { name: 'Save entry' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Choose at least one tithi.')
    await user.click(screen.getByLabelText('Shukla Ekadashi'))
    await user.click(screen.getByRole('button', { name: 'Save entry' }))
    expect(runtime.getState().diary.sadhanas[0]).toMatchObject({ kind: 'tithi', tithis: [10] })
  })

  it('picking a sitting suggests its usual time', async () => {
    const { user } = await open()
    await user.click(screen.getByText('New sadhana'))
    await user.selectOptions(screen.getByLabelText('Muhurta / sitting'), 'evening')
    expect(screen.getByLabelText('Scheduled or completed time')).toHaveValue('18:30')
  })
})
