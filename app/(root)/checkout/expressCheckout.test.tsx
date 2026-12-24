import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react'
import { FetchError } from '@/lib/api'
import CheckoutPage from './page'

const api = vi.hoisted(() => ({ create: vi.fn(), preview: vi.fn(), applePaySession: vi.fn() }))

vi.mock('@/lib/api', async (load) => ({ ...(await load<object>()), orderApi: api }))
vi.mock('@/app/context/CartContext', () => {
  const cart = {
    cartItems: [{ id: '1', name: 'Mantel', brand: 'B', size: 'M', price: 80, quantity: 1, defaultListingId: '5' }],
    itemCount: 1,
    totalPrice: 80,
  }
  return { useCart: () => cart }
})
vi.mock('@/app/context/AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { email: 'a@b.de' } }),
}))
vi.mock('@/hooks/useBrandShipping', () => ({ useShippingEstimate: () => ({ total: 5 }) }))
vi.mock('@/app/(root)/cart/components/CheckoutNavbar', () => ({ default: () => null }))
vi.mock('@/app/(root)/cart/components/CartFooter', () => ({ default: () => null }))
vi.mock('@/components/legal/WarrantyNotice', () => ({ default: () => null }))
vi.mock('./components/CheckoutAuthModal', () => ({ default: () => null }))
vi.mock('./components/SavedAddressSelector', async () => {
  const { useEffect } = await import('react')
  return {
    default: function Selector({ onChange }: { onChange: (s: unknown) => void }) {
      // eslint-disable-next-line react-hooks/exhaustive-deps
      useEffect(() => onChange({ mode: 'saved', id: 3 }), [])
      return null
    },
  }
})

class FakeSession {
  static STATUS_SUCCESS = 0
  static STATUS_FAILURE = 1
  static canMakePayments = () => true
  static count = 0
  static last: FakeSession
  onvalidatemerchant = () => {}
  onpaymentauthorized = () => {}
  oncancel = () => {}
  begin = () => {}
  abort = () => {}
  completeMerchantValidation = () => {}
  completePayment = () => {}
  constructor() { FakeSession.count += 1; FakeSession.last = this }
}

const applePay = () => screen.queryByRole('button', { name: 'Mit Apple Pay bezahlen' })
const paypal = () => screen.getByRole('button', { name: 'Mit PayPal bezahlen' })
const buy = () => screen.getAllByRole('button', { name: /Jetzt kaufen|Bitte warten/ })[0]

beforeEach(() => {
  vi.clearAllMocks()
  FakeSession.count = 0
  api.create.mockResolvedValue({ id: 1, orderNumber: 'ENU-1' })
  api.preview.mockResolvedValue({
    items: [], subtotal: 80, shippingBreakdown: [], shippingTotal: 5, total: 85, currency: 'EUR',
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('express checkout', () => {
  it('hides the Apple Pay button without ApplePaySession', () => {
    render(<CheckoutPage />)
    expect(applePay()).toBeNull()
    expect(paypal()).toBeTruthy()
  })

  it('sends neither payment field for the normal button', async () => {
    render(<CheckoutPage />)
    fireEvent.click(buy())
    await waitFor(() => expect(api.create).toHaveBeenCalled())
    expect(api.create.mock.calls[0][0]).toEqual({ items: [{ listingId: 5, quantity: 1 }], savedAddressId: 3 })
  })

  it('sends only paymentMethod for PayPal', async () => {
    render(<CheckoutPage />)
    fireEvent.click(paypal())
    await waitFor(() => expect(api.create).toHaveBeenCalled())
    expect(api.create.mock.calls[0][0]).toEqual({
      items: [{ listingId: 5, quantity: 1 }], savedAddressId: 3, paymentMethod: 'PAYPAL',
    })
  })

  it('does not open the Apple Pay sheet until the total is priced, then disables every pay button', async () => {
    vi.stubGlobal('ApplePaySession', FakeSession)
    render(<CheckoutPage />)
    fireEvent.click(applePay()!)
    expect(FakeSession.count).toBe(0)

    await waitFor(() => expect(api.preview).toHaveBeenCalled())
    await act(async () => {})
    fireEvent.click(applePay()!)
    expect(FakeSession.count).toBe(1)
    expect((applePay() as HTMLButtonElement).disabled).toBe(true)
    expect((paypal() as HTMLButtonElement).disabled).toBe(true)
    expect((buy() as HTMLButtonElement).disabled).toBe(true)
  })

  it('shows a declined Apple Pay payment next to the express buttons', async () => {
    vi.stubGlobal('ApplePaySession', FakeSession)
    api.create.mockRejectedValue(new FetchError(400, 'Zahlung abgelehnt.', 'declined', 'PAYMENT_DECLINED'))
    render(<CheckoutPage />)
    await waitFor(() => expect(api.preview).toHaveBeenCalled())
    await act(async () => {})
    fireEvent.click(applePay()!)
    await act(async () => {
      await (FakeSession.last.onpaymentauthorized as (e: unknown) => unknown)({ payment: { token: {} } })
    })
    const express = screen.getByRole('region', { name: 'Express-Checkout' })
    expect(within(express).getByText('Zahlung abgelehnt.')).toBeTruthy()
    expect((applePay() as HTMLButtonElement).disabled).toBe(false)
  })
})

// Below lg the first "Bestellübersicht" sits above the form; a code must be enterable there too.
describe('discount code in the top summary', () => {
  it('offers the code field there, sharing what is typed with the lower one', () => {
    render(<CheckoutPage />)
    fireEvent.click(screen.getAllByRole('button', { name: /Bestellübersicht/ })
      .find(b => b.getAttribute('aria-controls') === 'order-summary-top')!)

    const top = document.getElementById('order-summary-top')!
    fireEvent.change(within(top).getByPlaceholderText('Gutscheincode'), { target: { value: 'WINTER' } })

    const fields = screen.getAllByPlaceholderText('Gutscheincode') as HTMLInputElement[]
    expect(fields.map(f => f.value)).toEqual(['WINTER', 'WINTER'])
  })
})

describe('a rejected discount code', () => {
  const enter = (code: string) => {
    fireEvent.change(screen.getAllByPlaceholderText('Gutscheincode')[0], { target: { value: code } })
    fireEvent.submit(screen.getAllByPlaceholderText('Gutscheincode')[0].closest('form')!)
  }

  it('is not sent with the order, and the message stays', async () => {
    api.preview.mockImplementation(async (r: { discountCode?: string }) => {
      if (JSON.stringify(r).includes('FALSCH')) throw new FetchError(400, 'bad code')
      return { items: [], subtotal: 80, shippingBreakdown: [], shippingTotal: 5, total: 85, currency: 'EUR' }
    })
    render(<CheckoutPage />)
    enter('FALSCH')
    expect((await screen.findAllByText('Dieser Gutscheincode ist ungültig oder abgelaufen.', {}, { timeout: 3000 })).length).toBeGreaterThan(0)
    fireEvent.click(buy())
    await waitFor(() => expect(api.create).toHaveBeenCalled())
    expect(JSON.stringify(api.create.mock.calls[0][0])).not.toContain('FALSCH')
    expect(screen.getAllByText('Dieser Gutscheincode ist ungültig oder abgelaufen.').length).toBeGreaterThan(0)
  })
})
