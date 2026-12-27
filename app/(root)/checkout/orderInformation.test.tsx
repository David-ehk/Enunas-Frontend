import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { FetchError } from '@/lib/api'
import CheckoutPage from './page'

// What the customer must see, true and complete, before "Jetzt kaufen" orders anything (§ 312j BGB).

const api = vi.hoisted(() => ({ create: vi.fn(), preview: vi.fn() }))
const products = vi.hoisted(() => ({ getById: vi.fn() }))
const brands = vi.hoisted(() => ({ getShippingOrNull: vi.fn() }))
const shop = vi.hoisted(() => ({
  cart: { cartItems: [] as object[], itemCount: 1, totalPrice: 80 },
  address: { mode: 'saved', id: 3 } as object | null,
  auth: { isAuthenticated: true, isLoading: false, user: { email: 'a@b.de' } },
}))

vi.mock('@/lib/api', async (load) => ({ ...(await load<object>()), orderApi: api, productApi: products }))
vi.mock('@/lib/api/modules/publicBrandApi', () => ({ publicBrandApi: brands }))
vi.mock('@/app/context/CartContext', () => ({ useCart: () => shop.cart }))
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => shop.auth }))
vi.mock('@/app/(root)/cart/components/CheckoutNavbar', () => ({ default: () => null }))
vi.mock('@/app/(root)/cart/components/CartFooter', () => ({ default: () => null }))
vi.mock('@/components/legal/WarrantyNotice', () => ({ default: () => null }))
vi.mock('./components/CheckoutAuthModal', () => ({ default: () => null }))
vi.mock('./components/SavedAddressSelector', async () => {
  const { useEffect } = await import('react')
  return {
    default: function Selector({ onChange }: { onChange: (s: unknown) => void }) {
      // eslint-disable-next-line react-hooks/exhaustive-deps
      useEffect(() => onChange(shop.address), [])
      return null
    },
  }
})

const TOTAL = 'Gesamt'
const shipping = (deliveryDays: number | null) => ({ cost: 5, freeShippingThreshold: null, deliveryDays })
const price = (total: number) => ({
  items: [], subtotal: 80, shippingBreakdown: [], shippingTotal: total - 80, total, currency: 'EUR',
})
const euro = (text: string) => new RegExp(`${text}\\s€`)
const soldOutAtOrder = new FetchError(409, 'x', 'Insufficient stock for variant 17')
const buy = () => fireEvent.click(screen.getAllByRole('button', { name: /Jetzt kaufen/ })[0])
/** The total in the order summary, the only place that names it (the owner's word, 27 Dec 2026). */
const totals = () => screen.getAllByText(TOTAL).map(label => label.nextElementSibling!.textContent!)
const noTotal = () => { for (const text of totals()) expect(text).not.toMatch(/\d/) }
const priced = () => waitFor(() => {
  expect(totals().length).toBeGreaterThan(0)
  for (const text of totals()) expect(text).toMatch(euro('\\d,\\d\\d'))
})
const settled = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 600)) })

// Brand profiles are cached for the whole visit, so every test gets its own brand.
let visit = 0
function putInCart(quantity = 1) {
  shop.cart = {
    cartItems: [{
      id: '1', productId: '9', name: 'Mantel', brand: `Brand ${visit}`, size: 'M', price: 80, quantity,
      defaultListingId: '5', productPath: '/bekleidung/brand/mantel',
    }],
    itemCount: quantity,
    totalPrice: 80 * quantity,
  }
}

beforeEach(() => {
  vi.resetAllMocks()
  visit += 1
  shop.auth = { ...shop.auth, isAuthenticated: true }
  shop.address = { mode: 'saved', id: 3 }
  putInCart()
  products.getById.mockResolvedValue({ id: '9', details: { material: '100 % Wolle' } })
  brands.getShippingOrNull.mockResolvedValue(shipping(40))
  api.create.mockResolvedValue({ id: 1, orderNumber: 'ENU-1' })
  api.preview.mockResolvedValue(price(92.5))
})

describe('delivery time before the order', () => {
  it('names the general delivery time when the brand has set none', async () => {
    brands.getShippingOrNull.mockResolvedValue(shipping(null))
    render(<CheckoutPage />)
    expect((await screen.findAllByText('Lieferzeit: 2–7 Werktage')).length).toBeGreaterThan(0)
  })

  it('promises nothing and orders nothing while the brand is loading', async () => {
    brands.getShippingOrNull.mockReturnValue(new Promise(() => {}))
    render(<CheckoutPage />)
    await priced()
    expect(screen.queryByText(/2–7/)).toBeNull()
    expect(screen.getAllByText('Lieferzeit wird geladen …').length).toBeGreaterThan(0)
    buy()
    await settled()
    expect(api.create).not.toHaveBeenCalled()
    expect(screen.getAllByText('Die Lieferzeit wird noch geladen. Bitte einen Moment.').length).toBeGreaterThan(0)
  })

  it('says that it could not be loaded, and orders only after a retry has shown the real one', async () => {
    brands.getShippingOrNull.mockResolvedValue(null)
    render(<CheckoutPage />)
    await priced()
    const retry = await screen.findAllByRole('button', { name: 'Lieferzeit erneut laden' })
    expect(screen.queryByText(/2–7/)).toBeNull()

    brands.getShippingOrNull.mockResolvedValue(shipping(40))
    fireEvent.click(retry[0])
    expect((await screen.findAllByText('Lieferzeit: höchstens 40 Werktage')).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Lieferzeit erneut laden' })).toBeNull()
    expect(api.create).not.toHaveBeenCalled()
    buy()
    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(1))
  })

  it('does not order when the delivery time could not be loaded', async () => {
    brands.getShippingOrNull.mockResolvedValue(null)
    render(<CheckoutPage />)
    await priced()
    await screen.findAllByRole('button', { name: 'Lieferzeit erneut laden' })
    buy()
    await settled()
    expect(api.create).not.toHaveBeenCalled()
  })
})

describe('an item that is no longer sold', () => {
  const GONE = /„Mantel \(M\)“ ist nicht mehr erhältlich\. Bitte entferne den Artikel aus dem Warenkorb\./
  const refusal = new FetchError(409, 'Listing 5 is not active', 'Listing 5 is not active')

  it('does not hide the delivery time of the other items of its brand, and is named', async () => {
    const [gone] = shop.cart.cartItems
    shop.cart = { ...shop.cart, cartItems: [gone, { ...gone, id: '2', productId: '10', name: 'Schal', defaultListingId: '6' }] }
    brands.getShippingOrNull.mockImplementation(async (id: string) => (id === '10' ? shipping(40) : null))
    api.preview.mockRejectedValue(refusal)
    render(<CheckoutPage />)
    expect((await screen.findAllByText('Lieferzeit: höchstens 40 Werktage')).length).toBeGreaterThan(0)
    expect((await screen.findAllByText(GONE)).length).toBe(2)
  })

  it('is named as the reason also when the delivery time cannot be loaded because of it', async () => {
    brands.getShippingOrNull.mockResolvedValue(null)
    api.preview.mockRejectedValue(refusal)
    render(<CheckoutPage />)
    expect((await screen.findAllByText(GONE)).length).toBe(2)
    expect(screen.queryByText(/Wir konnten die Lieferzeit nicht laden/)).toBeNull()
    buy()
    await settled()
    expect(api.create).not.toHaveBeenCalled()
  })
})

describe('total at the order button', () => {
  it('shows no estimate as the total and orders nothing until the backend has priced the order', async () => {
    let answer: (value: unknown) => void = () => {}
    api.preview.mockReturnValue(new Promise(resolve => { answer = resolve }))
    render(<CheckoutPage />)
    await screen.findAllByText('Lieferzeit: höchstens 40 Werktage')
    await settled()
    noTotal()
    buy()
    await act(async () => {})
    expect(api.create).not.toHaveBeenCalled()
    expect(screen.getAllByText('Der Gesamtbetrag wird noch berechnet. Bitte einen Moment.').length).toBeGreaterThan(0)

    await act(async () => answer(price(92.5)))
    for (const text of totals()) expect(text).toMatch(euro('92,50'))
    expect(screen.queryByText('Der Gesamtbetrag wird noch berechnet. Bitte einen Moment.')).toBeNull()
    buy()
    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(1))
  })

  it('withdraws the total as soon as the cart no longer matches it', async () => {
    const page = render(<CheckoutPage />)
    await priced()
    api.preview.mockReturnValue(new Promise(() => {}))
    putInCart(2)
    page.rerender(<CheckoutPage />)
    noTotal()
    buy()
    await settled()
    expect(api.create).not.toHaveBeenCalled()
  })

  it('names the reason when pricing fails, and orders only after a retry', async () => {
    api.preview.mockRejectedValue(new FetchError(409, 'Mantel ist ausverkauft.', 'x'))
    render(<CheckoutPage />)
    const retry = await screen.findAllByRole('button', { name: 'Gesamtpreis erneut berechnen' })
    expect(screen.getAllByText(/Mantel ist ausverkauft\./).length).toBeGreaterThan(0)
    noTotal()

    api.preview.mockResolvedValue(price(92.5))
    fireEvent.click(retry[0])
    await priced()
    expect(api.create).not.toHaveBeenCalled()
    buy()
    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(1))
  })
})

describe('price of a line', () => {
  it('is the price of the backend once the total is final, not the one saved in the cart', async () => {
    api.preview.mockResolvedValue({
      ...price(125), subtotal: 120, shippingTotal: 5,
      items: [{ listingId: 5, productName: 'Mantel', quantity: 1, unitPrice: 120, lineTotal: 120 }],
    })
    render(<CheckoutPage />)
    fireEvent.click(screen.getAllByRole('button', { name: /Bestellübersicht/ })[0])
    expect(screen.getAllByText(euro('80,00')).length).toBeGreaterThan(0)
    await priced()
    expect(screen.queryByText(euro('80,00'))).toBeNull()
    // Line and subtotal.
    expect(screen.getAllByText(euro('120,00')).length).toBeGreaterThanOrEqual(2)
  })
})

describe('discount code', () => {
  const REFUSED = /Der Gutscheincode „WINTER“ wurde nicht angenommen\. Der Gesamtpreis ist ohne Rabatt\./
  const enterCode = (code: string) => {
    const field = screen.getAllByPlaceholderText('Gutscheincode')[0]
    fireEvent.change(field, { target: { value: code } })
    fireEvent.submit(field.closest('form')!)
  }
  const refuse = (message: string) => new FetchError(409, message, message)
  const soldOut = refuse('Insufficient stock for: Mantel (Schwarz / M) — requested: 1, available: 0')

  it('refused: says so at the button with the total without discount, and orders exactly that', async () => {
    api.preview.mockImplementation(async (r: { discountCode?: string }) => {
      if (r.discountCode) throw refuse('Discount code has expired')
      return price(92.5)
    })
    render(<CheckoutPage />)
    await priced()
    enterCode('WINTER')
    buy()
    expect(api.create).not.toHaveBeenCalled()
    expect((await screen.findAllByText(REFUSED, {}, { timeout: 3000 })).length).toBe(2)
    for (const text of totals()) expect(text).toMatch(euro('92,50'))
    buy()
    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(1))
    expect(api.create.mock.calls[0][0]).not.toHaveProperty('discountCode')
  })

  it('is not blamed for a sold out item', async () => {
    render(<CheckoutPage />)
    await priced()
    api.preview.mockRejectedValue(soldOut)
    enterCode('WINTER')
    expect((await screen.findAllByText(/„Mantel \(Schwarz \/ M\)“ ist ausverkauft\./, {}, { timeout: 3000 })).length).toBe(2)
    expect(screen.queryByText(/ungültig/)).toBeNull()
    expect(screen.queryByText(REFUSED)).toBeNull()
  })

  it('valid: says that the discount is applied', async () => {
    api.preview.mockResolvedValue({ ...price(82.5), discountAmount: 10 })
    render(<CheckoutPage />)
    enterCode('WINTER')
    expect((await screen.findAllByText(/✓ Rabatt angewendet \(−10,00/, {}, { timeout: 3000 })).length).toBeGreaterThan(0)
    expect(screen.queryByText('Wird geprüft…')).toBeNull()
  })

  it('valid: is sent again once the quantity was fixed', async () => {
    api.preview.mockRejectedValue(soldOut)
    putInCart(2)
    const page = render(<CheckoutPage />)
    enterCode('WINTER')
    await screen.findAllByText(/ist ausverkauft\./, {}, { timeout: 3000 })

    api.preview.mockResolvedValue({ ...price(82.5), discountAmount: 10 })
    putInCart(1)
    page.rerender(<CheckoutPage />)
    await priced()
    buy()
    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(1))
    expect(api.create.mock.calls[0][0]).toMatchObject({ discountCode: 'WINTER', items: [{ quantity: 1 }] })
  })
})

describe('no address chosen', () => {
  it.each([/Kaufen mit PayPal/, /Jetzt kaufen/])('%s orders nothing and says so at the address, where the page scrolls to', async (name) => {
    shop.address = null
    render(<CheckoutPage />)
    await screen.findAllByText('Lieferzeit: höchstens 40 Werktage')
    fireEvent.click(screen.getAllByRole('button', { name })[0])
    const address = screen.getByRole('region', { name: 'Lieferadresse' })
    expect(within(address).getByRole('alert').textContent).toMatch(/Bitte wähle eine Lieferadresse/)
    expect(screen.getAllByRole('alert').length).toBe(1)
    expect(api.create).not.toHaveBeenCalled()
  })
})

describe('order summary on phones', () => {
  it('starts closed, with material and delivery time under it', async () => {
    render(<CheckoutPage />)
    // Once in the bar on top, once right above "Jetzt kaufen".
    expect((await screen.findAllByText('Mantel · 100 % Wolle · Lieferzeit: höchstens 40 Werktage')).length).toBe(2)
    expect(screen.queryByRole('button', { name: 'Bestellübersicht einklappen' })?.closest('.hidden')).toBeTruthy()
  })
})

describe('material in the closed summary', () => {
  it.each([
    ['could not be loaded', () => products.getById.mockRejectedValue(new Error('down')), 'Material nicht verfügbar'],
    ['was not given by the brand', () => products.getById.mockResolvedValue({ id: '9', details: {} }), 'Material: keine Angabe'],
  ])('is not left out when it %s', async (_when, arrange, text) => {
    arrange()
    render(<CheckoutPage />)
    expect((await screen.findAllByText(`Mantel · ${text} · Lieferzeit: höchstens 40 Werktage`)).length).toBe(2)
  })
})

describe('below "Jetzt kaufen"', () => {
  it('stands the delivery area with the rights, not above it', () => {
    render(<CheckoutPage />)
    for (const button of screen.getAllByRole('button', { name: /Jetzt kaufen/ })) {
      expect(button.nextElementSibling?.textContent).toMatch(/^Lieferung innerhalb Deutschlands/)
    }
  })
})

describe('contact address', () => {
  it('shows the address of the account, where the order mail goes, and lets nobody type another', async () => {
    const page = render(<CheckoutPage />)
    expect(screen.getByText('a@b.de')).toBeInTheDocument()
    expect(page.container.querySelector('input[type="email"]')).toBeNull()
    await priced()
  })
})

describe('placing the order', () => {
  it('orders once on a double click', async () => {
    api.create.mockReturnValue(new Promise(() => {}))
    render(<CheckoutPage />)
    await priced()
    await screen.findAllByText('Lieferzeit: höchstens 40 Werktage')
    const button = screen.getAllByRole('button', { name: /Jetzt kaufen/ })[0]
    act(() => {
      button.click()
      button.click()
    })
    expect(api.create).toHaveBeenCalledTimes(1)
  })

  it('refused by the backend: asks for the price again, and orders only at the new total', async () => {
    render(<CheckoutPage />)
    await priced()
    await screen.findAllByText('Lieferzeit: höchstens 40 Werktage')
    api.create.mockRejectedValue(soldOutAtOrder)
    api.preview.mockResolvedValue(price(99.5))
    buy()
    await waitFor(noTotal)
    buy()
    expect(api.create).toHaveBeenCalledTimes(1)
    await priced()
    for (const text of totals()) expect(text).toMatch(euro('99,50'))
  })
})

describe('total for a guest', () => {
  it('is one plain total with shipping, without an error, although pricing needs a login', async () => {
    shop.auth = { ...shop.auth, isAuthenticated: false }
    api.preview.mockRejectedValue(new FetchError(401, 'Deine Sitzung ist abgelaufen.', 'x'))
    render(<CheckoutPage />)
    await settled()
    expect(totals().length).toBeGreaterThan(0)
    for (const text of totals()) expect(text).toMatch(euro('85,00'))
    expect(screen.queryByText(/voraussichtlich|endgültig/i)).toBeNull()
    expect(screen.queryByText(/Sitzung ist abgelaufen/)).toBeNull()
  })

  it('names no total anywhere while the shipping cost is unknown', async () => {
    shop.auth = { ...shop.auth, isAuthenticated: false }
    brands.getShippingOrNull.mockReturnValue(new Promise(() => {}))
    render(<CheckoutPage />)
    await settled()
    noTotal()
    // 80 for the item plus the standard rate: a guess, in no summary either.
    expect(screen.queryByText(euro('85,00'))).toBeNull()
  })
})

describe('material before the order', () => {
  it('says that it could not be loaded, links the article and offers a retry', async () => {
    products.getById.mockRejectedValue(new Error('down'))
    render(<CheckoutPage />)
    const retry = await screen.findAllByRole('button', { name: 'Material erneut laden' })
    expect(screen.getAllByRole('link', { name: 'Mantel ansehen' })[0].getAttribute('href')).toBe('/bekleidung/brand/mantel')

    products.getById.mockResolvedValue({ id: '9', details: { material: '100 % Wolle' } })
    fireEvent.click(retry[0])
    expect((await screen.findAllByText('Material: 100 % Wolle')).length).toBeGreaterThan(0)
  })

  it('says so when the brand gave no material', async () => {
    products.getById.mockResolvedValue({ id: '9', details: {} })
    render(<CheckoutPage />)
    expect((await screen.findAllByText(/Material: keine Angabe der Marke/)).length).toBeGreaterThan(0)
  })
})
