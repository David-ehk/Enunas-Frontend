// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import AccountPage from './page'

const auth = vi.hoisted(() => ({
  user: null, customer: null, isAuthenticated: false, isLoading: false, refreshUser: vi.fn(), logout: vi.fn(),
}))
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('@/app/context/WishlistContext', () => ({ useWishlist: () => ({ items: [] }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/app/Homepage/components/navbar', () => ({ default: () => null }))
vi.mock('@/app/Homepage/components/footer', () => ({ default: () => null }))
vi.mock('@/components/auth/GoogleLoginButton', () => ({ default: () => null }))

afterEach(cleanup)

it('links the privacy policy in the register form, in a new tab so the form is not lost', () => {
  render(<AccountPage />)
  fireEvent.click(screen.getByRole('button', { name: 'Registrieren' }))
  const link = screen.getByRole('link', { name: 'Datenschutzerklärung' })
  expect(link.closest('form')).not.toBeNull()
  expect(link.getAttribute('href')).toBe('/datenschutzerklaerung')
  expect(link.getAttribute('target')).toBe('_blank')
})
