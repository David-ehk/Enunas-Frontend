import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import ConfirmationClient from './ConfirmationClient'
import { rememberPendingCheckout } from '@/lib/paymentOutcome'

const mocks = vi.hoisted(() => ({ get: vi.fn(), clearCart: vi.fn() }))

vi.mock('@/lib/api', () => ({ orderApi: { getByOrderNumber: mocks.get, rollUpsellOffer: vi.fn() } }))
vi.mock('@/app/context/CartContext', () => ({ useCart: () => ({ clearCart: mocks.clearCart }) }))
vi.mock('@/app/Homepage/components/navbar', () => ({ default: () => null }))
vi.mock('@/app/(root)/cart/components/CartFooter', () => ({ default: () => null }))

beforeEach(() => {
  localStorage.clear()
  mocks.clearCart.mockClear()
  mocks.get.mockResolvedValue({
    id: 1, orderNumber: 'ENU-1', status: 'PENDING', awaitingBankTransfer: true, total: 85, items: [],
  })
})

describe('confirmation of an order waiting for a bank transfer', () => {
  it('says the order arrived, names the amount, and empties the cart it came from', async () => {
    rememberPendingCheckout('ENU-1')
    render(<ConfirmationClient orderNumber="ENU-1" />)
    expect(await screen.findByRole('heading', { name: 'Wir warten auf deine Überweisung.' })).toBeTruthy()
    expect(screen.getByText(/85,00\s€/)).toBeTruthy()
    expect(screen.queryByText(/storniert/)).toBeNull()
    // The page empties the cart in an effect, which React may run a moment after the heading is there.
    await waitFor(() => expect(mocks.clearCart).toHaveBeenCalledTimes(1))
  })

  it('promises no deadline, no reservation and no e-mail', async () => {
    const { container } = render(<ConfirmationClient orderNumber="ENU-1" />)
    await screen.findByRole('heading', { name: 'Wir warten auf deine Überweisung.' })
    expect(container.textContent).not.toMatch(/innerhalb von|zurückgelegt|E-Mail/)
  })

  it('leaves a newer cart alone when the page is opened later', async () => {
    render(<ConfirmationClient orderNumber="ENU-1" />)
    await screen.findByRole('heading', { name: 'Wir warten auf deine Überweisung.' })
    expect(mocks.clearCart).not.toHaveBeenCalled()
  })
})
