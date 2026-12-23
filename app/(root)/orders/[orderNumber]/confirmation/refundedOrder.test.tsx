import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import ConfirmationClient from './ConfirmationClient'
import { CartProvider, useCart } from '@/app/context/CartContext'
import { rememberPendingCheckout } from '@/lib/paymentOutcome'

const mocks = vi.hoisted(() => ({ get: vi.fn() }))

vi.mock('@/lib/api', () => ({ orderApi: { getByOrderNumber: mocks.get, rollUpsellOffer: vi.fn() } }))
vi.mock('@/app/Homepage/components/navbar', () => ({ default: () => null }))
vi.mock('@/app/(root)/cart/components/CartFooter', () => ({ default: () => null }))

const line = { id: '1-M-0-1', productId: '1', name: 'Mantel', price: 100, quantity: 2, size: 'M', image: '' }

const ItemCount = () => <output data-testid="count">{useCart().itemCount}</output>

// The real CartProvider: its clearCart changes on every render, which is what fed the loop.
const openRefundedOrder = async () => {
  render(<CartProvider><ItemCount /><ConfirmationClient orderNumber="ENU-1" /></CartProvider>)
  await screen.findByText(/wurde storniert/)
  await act(async () => { await new Promise(r => setTimeout(r, 50)) }) // let a loop show itself
}

let cartClears = 0

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('cart', JSON.stringify([line]))
  mocks.get.mockResolvedValue({ id: 1, orderNumber: 'ENU-1', status: 'CANCELLED', paidAt: '2026-12-01T10:00:00' })
  cartClears = 0
  const removeItem = Storage.prototype.removeItem
  vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(function (this: Storage, key: string) {
    // An endless loop would hang the test run, so stop it here.
    if (key === 'cart' && ++cartClears > 20) throw new Error('clearCart is looping')
    removeItem.call(this, key)
  })
})
afterEach(() => vi.restoreAllMocks())

describe('confirmation of a refunded order', () => {
  it('empties the cart once for the checkout that was just handed off', async () => {
    rememberPendingCheckout('ENU-1')
    await openRefundedOrder()
    expect(screen.getByTestId('count').textContent).toBe('0')
    expect(cartClears).toBe(1)
  })

  it('keeps a newer cart when an old refunded order is opened', async () => {
    await openRefundedOrder()
    expect(screen.getByTestId('count').textContent).toBe('2')
    expect(cartClears).toBe(0)
  })
})
