import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import Customers from './Customers'
import { adminApi } from '@/lib/api'
import type { AdminCustomer, ApiOrder } from '@/types/api'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

const mia = { id: 1, userId: 7, firstName: 'Mia', lastName: 'Muster', email: 'mia@example.com', totalOrders: 1 } as unknown as AdminCustomer
const paid = { id: 5, buyerId: 7, status: 'PAID', total: 80, createdAt: '2026-12-20T10:00:00', items: [] } as unknown as ApiOrder
const row = async () => within((await screen.findByText('Mia Muster')).closest('tr')!)
const kpi = (label: string) => within(screen.getByText(label).parentElement!)

describe('spending of the customers', () => {
  it('shows what a buyer paid and counts the buyer', async () => {
    vi.spyOn(adminApi.customers, 'getAll').mockResolvedValue([mia])
    render(<Customers orders={[paid]} />)
    expect((await row()).getByText('€ 80,00')).toBeTruthy()
    expect(kpi('Ø LTV').getByText('1 Käufer mit Bestellungen')).toBeTruthy()
  })

  it('is not available when the orders could not be loaded', async () => {
    vi.spyOn(adminApi.customers, 'getAll').mockResolvedValue([mia])
    render(<Customers orders={null} />)
    expect((await row()).getByText('nicht verfügbar')).toBeTruthy()
    expect(kpi('Ø LTV').getByText('nicht verfügbar')).toBeTruthy()
  })

  it('has no count beside "Kunden" when the customers could not be loaded', async () => {
    vi.spyOn(adminApi.customers, 'getAll').mockRejectedValue(new Error('500'))
    render(<Customers orders={[paid]} />)
    await screen.findByText('Kunden konnten nicht geladen werden.')
    expect(screen.getByRole('heading', { name: /^Kunden\s*\d*$/ }).textContent).toBe('Kunden')
  })

  it('shows no 0 when the customers could not be loaded', async () => {
    vi.spyOn(adminApi.customers, 'getAll').mockRejectedValue(new Error('500'))
    render(<Customers orders={[paid]} />)
    expect(await screen.findByText('Kunden konnten nicht geladen werden.')).toBeTruthy()
    expect(kpi('Kunden gesamt').getByText('nicht verfügbar')).toBeTruthy()
    expect(kpi('Ø LTV').queryByText(/0 Käufer/)).toBeNull()
  })
})
