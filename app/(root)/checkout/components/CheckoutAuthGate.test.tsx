// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import CheckoutAuthGate from './CheckoutAuthGate'

vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => ({ refreshUser: vi.fn() }) }))
vi.mock('@/components/auth/GoogleLoginButton', () => ({ default: () => null }))

afterEach(cleanup)

it('links the privacy policy in the register form, in a new tab so the form is not lost', () => {
  render(<CheckoutAuthGate />)
  fireEvent.click(screen.getByRole('button', { name: 'Registrieren' }))
  const link = screen.getByRole('link', { name: 'Datenschutzerklärung' })
  expect(link.closest('form')).not.toBeNull()
  expect(link.getAttribute('href')).toBe('/datenschutzerklaerung')
  expect(link.getAttribute('target')).toBe('_blank')
})
