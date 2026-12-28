import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import CheckoutPage from './page'

// The e-mail a guest types above the address is the one the sign-in popup starts with.

const shop = vi.hoisted(() => ({
  auth: { isAuthenticated: false, isLoading: false, user: null as { email: string } | null, refreshUser: () => {} },
}))

vi.mock('@/app/context/CartContext', () => {
  const cart = {
    cartItems: [{ id: '1', productId: '9', name: 'Mantel', brand: 'B', size: 'M', price: 80, quantity: 1, defaultListingId: '5' }],
    itemCount: 1,
    totalPrice: 80,
  }
  return { useCart: () => cart }
})
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => shop.auth }))
vi.mock('@/lib/api/modules/publicBrandApi', () => ({
  publicBrandApi: { getShippingOrNull: async () => ({ cost: 5, freeShippingThreshold: null, deliveryDays: 4 }) },
}))
vi.mock('@/app/(root)/cart/components/CheckoutNavbar', () => ({ default: () => null }))
vi.mock('@/app/(root)/cart/components/CartFooter', () => ({ default: () => null }))
vi.mock('@/components/legal/WarrantyNotice', () => ({ default: () => null }))
vi.mock('@/components/auth/GoogleLoginButton', () => ({ default: () => null }))
vi.mock('./components/SavedAddressSelector', () => ({ default: () => null }))

const field = () => screen.queryByRole('textbox', { name: 'E-Mail-Adresse' }) as HTMLInputElement | null
const type = (value: string) => fireEvent.change(field()!, { target: { value } })
const buy = () => fireEvent.click(screen.getAllByRole('button', { name: /Jetzt kaufen/ })[0])
const popup = () => within(screen.getByRole('dialog', { name: 'Anmeldung' }))
const popupEmail = () => (popup().getByPlaceholderText('E-Mail') as HTMLInputElement).value

beforeEach(() => {
  shop.auth = { ...shop.auth, isAuthenticated: false, isLoading: false, user: null }
})

describe('checkout e-mail of a guest', () => {
  it('is typed above the address and carried into sign-in and registration', () => {
    render(<CheckoutPage />)
    type('neu@kunde.de')
    buy()
    expect(popupEmail()).toBe('neu@kunde.de')
    fireEvent.click(popup().getByRole('button', { name: 'Registrieren' }))
    expect(popupEmail()).toBe('neu@kunde.de')
  })

  it('takes a later correction into the popup', () => {
    render(<CheckoutPage />)
    type('falsch@kunde.de')
    buy()
    fireEvent.click(popup().getByRole('button', { name: 'Schließen' }))
    type('richtig@kunde.de')
    buy()
    expect(popupEmail()).toBe('richtig@kunde.de')
  })
})
