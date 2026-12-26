import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import GoogleLoginButton from './GoogleLoginButton'

vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => ({ refreshUser: vi.fn() }) }))
// Google's script cannot run here.
vi.mock('@/lib/googleIdentity', () => ({
  getGoogleClientId: () => 'client', ensureGoogleIdentityReady: async () => true,
  renderGoogleButton: () => true, setGoogleCredentialHandler: () => {},
}))

afterEach(cleanup)

// The first Google login creates an account, also on the login tab.
it('links the privacy policy at the button of the login tab', () => {
  render(<GoogleLoginButton context="login" onError={vi.fn()} />)
  const link = screen.getByRole('link', { name: 'Datenschutzerklärung' })
  expect(link.getAttribute('href')).toBe('/datenschutzerklaerung')
  expect(link.getAttribute('target')).toBe('_blank')
})

it('leaves the link to the form on the register tab, so it stands there once', () => {
  render(<GoogleLoginButton context="register" onError={vi.fn()} />)
  expect(screen.queryByRole('link', { name: 'Datenschutzerklärung' })).toBeNull()
})
