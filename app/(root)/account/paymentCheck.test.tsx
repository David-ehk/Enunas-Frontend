import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import Bestellungen from './components/Bestellungen'

const mocks = vi.hoisted(() => ({
  getMyOrders: vi.fn(), check: vi.fn(),
  auth: { user: { email: 'a@b.de', role: 'CUSTOMER' }, isLoading: false },
}))
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => mocks.auth }))
vi.mock('@/lib/api', () => ({
  orderApi: { getMyOrders: mocks.getMyOrders, checkPayment: mocks.check }, FetchError: class extends Error {},
}))

const order = (over: object = {}) => ({
  id: 7, orderNumber: 'ENU-7', status: 'PENDING', total: 85, items: [], createdAt: '2026-12-24T10:00:00Z', ...over,
})
const row = () => screen.getByRole('button', { name: /ENU-7/ })
const settle = () => act(async () => {})

async function openOrder(over: object = {}) {
  mocks.getMyOrders.mockResolvedValue({ content: [order(over)] })
  render(<Bestellungen />)
  await screen.findByText('ENU-7')
  expect(mocks.check).not.toHaveBeenCalled()
  fireEvent.click(row())
  await settle()
}

beforeEach(() => { mocks.check.mockReset() })

describe('payment check in the account', () => {
  it('asks once when a pending order is opened, and shows the returned order', async () => {
    mocks.check.mockResolvedValue(order({ awaitingBankTransfer: true }))
    await openOrder()
    expect(screen.getByText('Wartet auf Überweisung')).toBeTruthy()
    fireEvent.click(row())
    fireEvent.click(row())
    await settle()
    expect(mocks.check.mock.calls).toEqual([[7]])
  })

  it.each(['PAID', 'CANCELLED'])('does not ask for a %s order', async (status) => {
    await openOrder({ status })
    expect(mocks.check).not.toHaveBeenCalled()
  })

  it('changes nothing when the check fails', async () => {
    mocks.check.mockRejectedValue(new Error('404'))
    await openOrder()
    expect(mocks.check).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Zahlung ausstehend')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
