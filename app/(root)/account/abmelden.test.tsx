// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import AccountSidebar from './components/AccountSidebar'
import Einstellungen from './components/Einstellungen'

const auth = vi.hoisted(() => ({
  user: { email: 'a@b.de', role: 'CUSTOMER' },
  customer: null,
  refreshUser: vi.fn(),
  logout: vi.fn(),
  isLoading: false,
}))

vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

afterEach(() => {
  cleanup()
  auth.logout.mockClear()
  auth.user.role = 'CUSTOMER'
})

describe('Abmelden', () => {
  it('is not part of the tab row on phones', () => {
    render(<AccountSidebar active="uebersicht" onChange={vi.fn()} />)
    const tabs = screen.getByRole('navigation', { name: 'Konto Navigation' })
    expect(within(tabs).queryByRole('button', { name: 'Abmelden' })).toBeNull()
  })

  it.each(['CUSTOMER', 'BRAND_PARTNER'])('signs out from Einstellungen (%s)', (role) => {
    auth.user.role = role
    render(<Einstellungen />)
    fireEvent.click(screen.getByRole('button', { name: 'Abmelden' }))
    expect(auth.logout).toHaveBeenCalledTimes(1)
  })
})
