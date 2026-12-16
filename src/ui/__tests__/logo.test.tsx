import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/react'
import { Header } from '../../shell/Header'
import { renderWithDiary } from '../../test/harness'
import { Logo } from '../Logo'
import { Splash } from '../Splash'
import { render } from '@testing-library/react'

describe('logo', () => {
  it('the header shows the logo beside the name, as one link home', async () => {
    await renderWithDiary(<Header onSetupProfile={() => {}} />, { profile: { name: 'T', location: 'Kochi' } })
    const link = screen.getByRole('link', { name: 'Saadhana Diary, Today' })
    expect(link).toHaveAttribute('href', '/')
    expect(link.querySelector('img')).not.toBeNull()
    expect(link).toHaveTextContent('Saadhana Diary')
  })
  it('is decorative next to text and labelled when it stands alone', () => {
    const { container } = render(<Logo size={40} />)
    expect(container.querySelector('img')).toHaveAttribute('alt', '')
    render(<Splash />)
    expect(screen.getByRole('img', { name: 'Saadhana Diary' })).toBeInTheDocument()
  })
})
