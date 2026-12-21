import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import PasswortVergessenPage from './page'

const api = vi.hoisted(() => ({ requestPasswordReset: vi.fn(), resetPassword: vi.fn() }))
vi.mock('@/lib/api/modules/authApi', () => ({ authApi: api }))
vi.mock('@/app/Homepage/components/navbar', () => ({ default: () => null }))
vi.mock('@/app/Homepage/components/footer', () => ({ default: () => null }))

afterEach(cleanup)

// Someone who already has the email must reach the code field without a second code being sent.
describe('"Ich habe schon einen Code"', () => {
  const haveCode = () => fireEvent.click(screen.getByRole('button', { name: 'Ich habe schon einen Code' }))

  it('opens the code field without sending a new code', () => {
    render(<PasswortVergessenPage />)
    fireEvent.change(screen.getByPlaceholderText('E-Mail'), { target: { value: 'kundin@example.de' } })
    haveCode()

    expect(screen.getByPlaceholderText('6-stelliger Code')).toBeDefined()
    expect(api.requestPasswordReset).not.toHaveBeenCalled()
  })

  it('stays on the email step while the address is missing, which the reset needs', () => {
    render(<PasswortVergessenPage />)
    haveCode()

    expect(screen.queryByPlaceholderText('6-stelliger Code')).toBeNull()
  })
})
