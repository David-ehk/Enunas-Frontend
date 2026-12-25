import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import VendorPage from './page'
import { brandApi } from '@/lib/api/modules/brandApi'

const router = { replace: vi.fn() }
const auth = { user: { role: 'BRAND_PARTNER', email: 'a@b.de' }, logout: vi.fn(), isLoading: false }
vi.mock('next/navigation', () => ({ useRouter: () => router }))
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('./_components/Overview', () => ({ default: () => null }))

afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('offers no settings form when the brand could not be loaded, it would overwrite the stored data', async () => {
  vi.spyOn(brandApi, 'getMe').mockRejectedValue(new Error('500'))
  render(<VendorPage />)
  fireEvent.click(screen.getAllByRole('button', { name: 'Einstellungen' })[0])
  expect(await screen.findByText(/lade die Seite neu/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Speichern' })).toBeNull()
})
