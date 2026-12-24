import { it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import Orders from './Orders'
import { adminApi } from '@/lib/api'
import type { ApiOrder } from '@/types/api'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('names the customer of each order and finds the order by it', async () => {
  vi.spyOn(adminApi.orders, 'getAll').mockResolvedValue([
    { id: 1, orderNumber: 'EN-1', buyerId: 7, buyerEmail: 'mia@example.com', status: 'PAID', total: 10, createdAt: '2026-12-20T10:00:00', items: [] },
    { id: 2, orderNumber: 'EN-2', buyerId: 8, buyerEmail: 'tom@example.com', status: 'PAID', total: 10, createdAt: '2026-12-20T10:00:00', items: [] },
  ] as unknown as ApiOrder[])
  render(<Orders customers={[]} />)
  expect(await screen.findByText('mia@example.com')).toBeTruthy()
  fireEvent.change(screen.getByPlaceholderText(/Kundenname/), { target: { value: 'tom@' } })
  expect(screen.getByText('EN-2')).toBeTruthy()
  expect(screen.queryByText('EN-1')).toBeNull()
})
