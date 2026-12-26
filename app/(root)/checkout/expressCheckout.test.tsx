import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react'
import { FetchError } from '@/lib/api'
import { germanErrorMessage } from '@/lib/api/errorCopy'
import CheckoutPage from './page'

const api = vi.hoisted(() => ({ create: vi.fn(), preview: vi.fn(), applePaySession: vi.fn() }))
const products = vi.hoisted(() => ({ getById: vi.fn() }))

vi.mock('@/lib/api', async (load) => ({ ...(await load<object>()), orderApi: api, productApi: products }))
vi.mock('@/app/context/CartContext', () => {
  const cart = {
    cartItems: [{ id: '1', productId: '9', name: 'Mantel', brand: 'B', size: 'M', price: 80, quantity: 1, defaultListingId: '5' }],
    itemCount: 1,
    totalPrice: 80,
  }
  return { useCart: () => cart }
})
vi.mock('@/app/context/AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { email: 'a@b.de' } }),
}))
vi.mock('@/lib/api/modules/publicBrandApi', () => ({
  publicBrandApi: { getShippingOrNull: async () => ({ cost: 5, freeShippingThreshold: null, deliveryDays: 4 }) },
}))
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

const choose = (name: RegExp) => fireEvent.click(screen.getByRole('radio', { name }))
// Each button exists twice: below the form on large screens, below the summary on small ones.
const applePay = () => screen.queryAllByRole('button', { name: 'Kaufen mit Apple Pay' })
// Nothing can be ordered before the backend has named the total.
const priced = () => waitFor(() => expect(screen.getAllByText('Gesamtpreis inkl. MwSt. und Versand').length).toBe(2))
const buy = () => screen.getAllByRole('button', { name: /Jetzt kaufen|Bitte warten/ })[0]

beforeEach(() => {
  vi.clearAllMocks()
  FakeSession.count = 0
  products.getById.mockResolvedValue({ id: '9', details: { material: '100 % Wolle' } })
  api.create.mockResolvedValue({ id: 1, orderNumber: 'ENU-1' })
  api.preview.mockResolvedValue({
    items: [], subtotal: 80, shippingBreakdown: [], shippingTotal: 5, total: 85, currency: 'EUR',
  })
})
afterEach(() => vi.unstubAllGlobals())

// § 312j BGB: only a button that says so may place an order. Choosing a payment method never does.
describe('payment choice', () => {
  it('offers no Apple Pay without ApplePaySession', () => {
    render(<CheckoutPage />)
    expect(screen.queryByRole('radio', { name: /Apple Pay/ })).toBeNull()
    expect(screen.getByRole('radio', { name: /PayPal/ })).toBeTruthy()
  })

  it('sends neither payment field when nothing was chosen', async () => {
    render(<CheckoutPage />)
    await priced()
    fireEvent.click(buy())
    await waitFor(() => expect(api.create).toHaveBeenCalled())
    expect(api.create.mock.calls[0][0]).toEqual({ items: [{ listingId: 5, quantity: 1 }], savedAddressId: 3, expectedTotal: 85 })
  })

  it('choosing PayPal orders nothing; "Jetzt kaufen" then sends only paymentMethod', async () => {
    render(<CheckoutPage />)
    choose(/PayPal/)
    await priced()
    expect(api.create).not.toHaveBeenCalled()

    fireEvent.click(buy())
    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(1))
    expect(api.create.mock.calls[0][0]).toEqual({
      items: [{ listingId: 5, quantity: 1 }], savedAddressId: 3, expectedTotal: 85, paymentMethod: 'PAYPAL',
    })
  })

  it('replaces "Jetzt kaufen" by the Apple Pay buy button, which waits for the priced total', async () => {
    vi.stubGlobal('ApplePaySession', FakeSession)
    render(<CheckoutPage />)
    choose(/Apple Pay/)
    expect(screen.queryByRole('button', { name: /Jetzt kaufen/ })).toBeNull()
    fireEvent.click(applePay()[0])
    expect(FakeSession.count).toBe(0)

    await waitFor(() => expect(api.preview).toHaveBeenCalled())
    await act(async () => {})
    fireEvent.click(applePay()[0])
    expect(FakeSession.count).toBe(1)
    for (const button of applePay()) expect((button as HTMLButtonElement).disabled).toBe(true)
    // The method cannot change while the sheet is open, or a second order could be placed.
    expect((screen.getByRole('radio', { name: /PayPal/ }) as HTMLInputElement).disabled).toBe(true)
  })

  it('never orders without Apple Pay when the form is submitted with Apple Pay chosen', async () => {
    vi.stubGlobal('ApplePaySession', FakeSession)
    render(<CheckoutPage />)
    choose(/Apple Pay/)
    fireEvent.submit(document.getElementById('checkout-form')!)
    await act(async () => {})
    expect(api.create).not.toHaveBeenCalled()
  })

  it('orders with Apple Pay exactly what was priced, for the amount in the sheet', async () => {
    const amounts: string[] = []
    vi.stubGlobal('ApplePaySession', class extends FakeSession {
      constructor(_version: number, request: { total: { amount: string } }) {
        super()
        amounts.push(request.total.amount)
      }
    })
    render(<CheckoutPage />)
    choose(/Apple Pay/)
    await priced()
    fireEvent.click(applePay()[0])
    await act(async () => {
      await (FakeSession.last.onpaymentauthorized as (e: unknown) => unknown)({ payment: { token: { a: 1 } } })
    })
    expect(amounts).toEqual(['85.00'])
    expect(api.create).toHaveBeenCalledTimes(1)
    expect(api.create.mock.calls[0][0]).toEqual({
      ...api.preview.mock.lastCall![0], expectedTotal: 85, paymentMethod: 'APPLE_PAY', applePayPaymentToken: expect.any(String),
    })
  })

  it('shows a declined Apple Pay payment and unlocks the button', async () => {
    vi.stubGlobal('ApplePaySession', FakeSession)
    api.create.mockRejectedValue(new FetchError(400, 'Zahlung abgelehnt.', 'declined', 'PAYMENT_DECLINED'))
    render(<CheckoutPage />)
    choose(/Apple Pay/)
    await waitFor(() => expect(api.preview).toHaveBeenCalled())
    await act(async () => {})
    fireEvent.click(applePay()[0])
    await act(async () => {
      await (FakeSession.last.onpaymentauthorized as (e: unknown) => unknown)({ payment: { token: {} } })
    })
    expect(screen.getAllByRole('alert').some(el => el.textContent === 'Zahlung abgelehnt.')).toBe(true)
    expect((applePay()[0] as HTMLButtonElement).disabled).toBe(false)
  })
})

describe('the total changed since it was shown', () => {
  const TOTAL_CHANGED = 'Der Preis hat sich geändert. Es wurde nichts bestellt. Bitte prüfe den neuen Gesamtbetrag und bestelle dann erneut.'
  const alerts = () => screen.getAllByRole('alert').map(el => el.textContent)
  const failOnce = () => {
    localStorage.clear()
    api.create.mockRejectedValueOnce(new FetchError(
      409, germanErrorMessage(409, 'total changed', 'TOTAL_CHANGED'), 'total changed', 'TOTAL_CHANGED',
    ))
    api.preview.mockResolvedValue({
      items: [], subtotal: 85, shippingBreakdown: [], shippingTotal: 5, total: 90, currency: 'EUR',
    })
  }
  const newTotal = () => waitFor(() => expect(screen.getAllByText(/^90,00\s€$/).length).toBeGreaterThan(0))

  it('says so, shows the new total and orders nothing until the next click', async () => {
    render(<CheckoutPage />)
    await priced()
    failOnce()
    fireEvent.click(buy())
    await waitFor(() => expect(alerts()).toContain(TOTAL_CHANGED))
    await newTotal()
    await priced()
    expect(api.create).toHaveBeenCalledTimes(1)
    expect(api.create.mock.calls[0][0].expectedTotal).toBe(85)
    // Every way on to payment or confirmation remembers the order first.
    expect(localStorage.length).toBe(0)
    expect(screen.getAllByText('Mantel').length).toBeGreaterThan(0)

    fireEvent.click(buy())
    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(2))
    expect(api.create.mock.calls[1][0].expectedTotal).toBe(90)
  })

  it('does the same with Apple Pay, without success and without a second order by itself', async () => {
    const complete = vi.fn()
    vi.stubGlobal('ApplePaySession', class extends FakeSession { completePayment = complete })
    render(<CheckoutPage />)
    choose(/Apple Pay/)
    await priced()
    failOnce()
    fireEvent.click(applePay()[0])
    await act(async () => {
      await (FakeSession.last.onpaymentauthorized as (e: unknown) => unknown)({ payment: { token: {} } })
    })
    expect(alerts()).toContain(TOTAL_CHANGED)
    await newTotal()
    await priced()
    expect(complete.mock.calls).toEqual([[FakeSession.STATUS_FAILURE]])
    // Every way on to payment or confirmation remembers the order first.
    expect(localStorage.length).toBe(0)
    expect(api.create).toHaveBeenCalledTimes(1)
    expect((applePay()[0] as HTMLButtonElement).disabled).toBe(false)
  })
})

// § 312j(2) BGB with Art. 246a § 1 EGBGB: essential features and links directly before the order.
describe('information before the order', () => {
  it('names material and delivery time of each item', async () => {
    render(<CheckoutPage />)
    expect((await screen.findAllByText('Material: 100 % Wolle')).length).toBeGreaterThan(0)
    expect((await screen.findAllByText('Lieferzeit: höchstens 4 Werktage')).length).toBeGreaterThan(0)
  })

  it('links the withdrawal instruction, the terms and the privacy policy next to each order button', () => {
    render(<CheckoutPage />)
    const hrefs = (name: string) => screen.getAllByRole('link', { name }).map(a => a.getAttribute('href'))
    expect(hrefs('Widerrufsbelehrung')).toEqual(['/widerrufsbelehrung', '/widerrufsbelehrung'])
    expect(hrefs('AGB')).toEqual(['/agbs', '/agbs'])
    expect(hrefs('Datenschutzerklärung')).toEqual(['/datenschutzerklaerung', '/datenschutzerklaerung'])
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
