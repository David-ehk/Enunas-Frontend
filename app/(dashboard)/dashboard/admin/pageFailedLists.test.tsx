import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import AdminPage from './page'
import { adminApi } from '@/lib/api'
import { businessApi } from '@/lib/api/modules/businessApi'
import { paymentAlertsApi } from '@/lib/api/modules/paymentAlertsApi'

// Unlike page.test.tsx this uses the real "Übersicht": does the page hand down that a list is unknown?
const router = { replace: vi.fn() }
const auth = { user: { role: 'ADMIN', email: 'a@b.de' }, logout: vi.fn(), isLoading: false }
vi.mock('next/navigation', () => ({ useRouter: () => router }))
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => auth }))

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn())
  for (const list of [adminApi.brands, adminApi.products, adminApi.customers, adminApi.orders]) {
    vi.spyOn(list, 'getAll').mockRejectedValue(new Error('500'))
  }
  vi.spyOn(adminApi.orders, 'countByStatus').mockRejectedValue(new Error('500'))
  vi.spyOn(paymentAlertsApi, 'list').mockRejectedValue(new Error('500'))
  vi.spyOn(businessApi, 'overview').mockReturnValue(new Promise(() => {}))
  vi.spyOn(businessApi, 'totals').mockReturnValue(new Promise(() => {}))
  vi.spyOn(businessApi, 'listExcluded').mockResolvedValue([])
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

it('shows no 0 for payment alerts and orders that could not be loaded', async () => {
  render(<AdminPage />)
  expect((await screen.findByRole('button', { name: /Zahlungswarnungen offen/ })).textContent).toBe('nicht verfügbarZahlungswarnungen offen')
  expect(screen.getByRole('button', { name: /Rückgabeanfragen offen/ }).textContent).toBe('nicht verfügbarRückgabeanfragen offen')

  fireEvent.click(screen.getAllByRole('button', { name: /^Geschäftszahlen/ })[0])
  fireEvent.click(screen.getByRole('tab', { name: /usgeschlossen|usschl/ }))
  await screen.findByText('Keine Bestellung ausgeschlossen.')
  fireEvent.click(screen.getByRole('button', { name: /ausschließen/ }))
  expect(screen.getByText('Bestellungen konnten nicht geladen werden.')).toBeTruthy()
})
