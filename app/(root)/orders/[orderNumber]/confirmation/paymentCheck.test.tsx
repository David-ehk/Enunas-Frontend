import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import ConfirmationClient from './ConfirmationClient'

const mocks = vi.hoisted(() => ({ get: vi.fn(), check: vi.fn() }))

vi.mock('@/lib/api', () => ({
  orderApi: { getByOrderNumber: mocks.get, checkPayment: mocks.check, rollUpsellOffer: vi.fn().mockResolvedValue(null) },
}))
vi.mock('@/app/context/CartContext', () => {
  const cart = { clearCart: vi.fn() }
  return { useCart: () => cart }
})
vi.mock('@/app/Homepage/components/navbar', () => ({ default: () => null }))
vi.mock('@/app/(root)/cart/components/CartFooter', () => ({ default: () => null }))

const order = (over: object = {}) => ({ id: 7, orderNumber: 'ENU-7', status: 'PENDING', total: 85, items: [], ...over })
const waitOutPolling = async () => {
  for (let i = 0; i < 11; i++) await act(async () => { await vi.advanceTimersByTimeAsync(3000) })
}

beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); mocks.get.mockReset(); mocks.check.mockReset() })
afterEach(() => vi.useRealTimers())

describe('payment check on the confirmation page', () => {
  it('asks once with the numeric id, although the page keeps polling', async () => {
    mocks.get.mockResolvedValue(order())
    mocks.check.mockResolvedValue(order())
    render(<ConfirmationClient orderNumber="ENU-7" />)
    await waitOutPolling()
    expect(mocks.get.mock.calls.length).toBeGreaterThan(1)
    expect(mocks.check.mock.calls).toEqual([[7]])
  })

  it('shows the returned order', async () => {
    mocks.get.mockResolvedValue(order())
    mocks.check.mockResolvedValue(order({ awaitingBankTransfer: true }))
    render(<ConfirmationClient orderNumber="ENU-7" />)
    await act(async () => { await vi.advanceTimersByTimeAsync(10) })
    expect(screen.getByRole('heading').textContent).toBe('Wir warten auf deine Überweisung.')
  })

  it.each([['PAID', '2026-12-24T10:00:00Z'], ['CANCELLED', null]])('does not ask for a %s order', async (status, paidAt) => {
    mocks.get.mockResolvedValue(order({ status, paidAt }))
    render(<ConfirmationClient orderNumber="ENU-7" />)
    await act(async () => { await vi.advanceTimersByTimeAsync(10) })
    expect(mocks.check).not.toHaveBeenCalled()
  })

  it('changes nothing when the check fails', async () => {
    mocks.get.mockResolvedValue(order())
    mocks.check.mockRejectedValue(new Error('404'))
    render(<ConfirmationClient orderNumber="ENU-7" />)
    await waitOutPolling()
    expect(screen.getByRole('heading').textContent).toBe('Zahlung noch nicht bestätigt.')
    expect(mocks.check).toHaveBeenCalledTimes(1)
  })
})
