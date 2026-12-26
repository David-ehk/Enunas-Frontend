import { afterEach, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { AuthProvider } from '@/app/context/AuthContext'
import PasswortVergessenPage from './page'

const api = vi.hoisted(() => ({ requestPasswordReset: vi.fn(), resetPassword: vi.fn() }))
vi.mock('@/lib/api/modules/authApi', () => ({ authApi: api }))
vi.mock('@/app/Homepage/components/navbar', () => ({ default: () => null }))
vi.mock('@/app/Homepage/components/footer', () => ({ default: () => null }))

afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); vi.unstubAllEnvs() })

const type = (placeholder: string, value: string) =>
  fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value } })

// The backend ends every login at a reset, so the one stored in this browser is dead.
it.each([
  { answer: 'worked', token: null },
  { answer: 'failed', token: 'alt' },
])('clears the login of this browser only when the reset worked: $answer', async ({ answer, token }) => {
  vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.test')
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ id: 1, role: 'BRAND_PARTNER' }), { status: 200 })))
  if (answer === 'worked') api.resetPassword.mockResolvedValue(undefined)
  else api.resetPassword.mockRejectedValue(new Error('400'))
  localStorage.setItem('enunas_token', 'alt')
  render(<AuthProvider><PasswortVergessenPage /></AuthProvider>)
  type('E-Mail', 'kundin@example.de')
  fireEvent.click(screen.getByRole('button', { name: 'Ich habe schon einen Code' }))
  type('6-stelliger Code', '123456')
  type('Neues Passwort (mind. 8 Zeichen)', 'neuespasswort')
  type('Neues Passwort wiederholen', 'neuespasswort')
  fireEvent.click(screen.getByRole('button', { name: 'Passwort speichern' }))
  if (answer === 'worked') expect((await screen.findByRole('link', { name: 'Zur Kundenanmeldung' })).getAttribute('href')).toBe('/account')
  else expect(await screen.findByRole('alert')).toBeTruthy()
  expect(localStorage.getItem('enunas_token')).toBe(token)
})
