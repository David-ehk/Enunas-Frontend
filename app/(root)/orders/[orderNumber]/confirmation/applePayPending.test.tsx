import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import ConfirmationClient from './ConfirmationClient'
import { rememberChargedCheckout, rememberPendingCheckout } from '@/lib/paymentOutcome'

const mocks = vi.hoisted(() => ({ get: vi.fn(), clearCart: vi.fn() }))

vi.mock('@/lib/api', () => ({ orderApi: { getByOrderNumber: mocks.get, rollUpsellOffer: vi.fn() } }))
vi.mock('@/app/context/CartContext', () => ({ useCart: () => ({ clearCart: mocks.clearCart }) }))
vi.mock('@/app/Homepage/components/navbar', () => ({ default: () => null }))
vi.mock('@/app/(root)/cart/components/CartFooter', () => ({ default: () => null }))

const waitOutPolling = async () => {
  for (let i = 0; i < 11; i++) await act(async () => { await vi.advanceTimersByTimeAsync(3000) })
}

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  mocks.clearCart.mockClear()
  mocks.get.mockResolvedValue({ id: 1, orderNumber: 'ENU-1', status: 'PENDING' })
  rememberPendingCheckout('ENU-1')
})
afterEach(() => vi.useRealTimers())

describe('confirmation of a still-pending order', () => {
  it('tells an Apple Pay customer not to pay again and empties the cart', async () => {
    rememberChargedCheckout('ENU-1')
    render(<ConfirmationClient orderNumber="ENU-1" />)
    await waitOutPolling()
    expect(screen.getByRole('heading').textContent).toBe('Bestellung eingegangen.')
    expect(screen.getByText(/Bitte bezahle nicht erneut/)).toBeTruthy()
    expect(screen.queryByText(/abgebrochen/)).toBeNull()
    expect(screen.getByText(/Bitte bezahle nicht erneut/).textContent).not.toMatch(/E-Mail/)
    expect(mocks.clearCart).toHaveBeenCalledTimes(1)
  })

  it('does not empty a newer cart when the page is opened again', async () => {
    rememberChargedCheckout('ENU-1')
    const first = render(<ConfirmationClient orderNumber="ENU-1" />)
    await waitOutPolling()
    first.unmount()

    mocks.clearCart.mockClear()
    mocks.get.mockResolvedValue({ id: 1, orderNumber: 'ENU-1', status: 'PAID' })
    render(<ConfirmationClient orderNumber="ENU-1" />)
    await act(async () => { await vi.advanceTimersByTimeAsync(10) })
    expect(mocks.clearCart).not.toHaveBeenCalled()
  })

  it('keeps the cart and today’s text for a redirect payment', async () => {
    render(<ConfirmationClient orderNumber="ENU-1" />)
    await waitOutPolling()
    expect(screen.getByRole('heading').textContent).toBe('Zahlung noch nicht bestätigt.')
    expect(mocks.clearCart).not.toHaveBeenCalled()
  })
})
