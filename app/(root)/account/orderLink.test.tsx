// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import AccountPage from './page'
import { accountOrderHref } from '@/lib/account'

const mocks = vi.hoisted(() => ({
  getMyOrders: vi.fn(),
  auth: {
    user: { email: 'a@b.de', role: 'CUSTOMER' }, customer: null, isAuthenticated: true,
    isLoading: false, refreshUser: vi.fn(), logout: vi.fn(),
  },
}))
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => mocks.auth }))
vi.mock('@/app/context/WishlistContext', () => ({ useWishlist: () => ({ items: [] }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/app/Homepage/components/navbar', () => ({ default: () => null }))
vi.mock('@/app/Homepage/components/footer', () => ({ default: () => null }))
vi.mock('@/lib/api', () => ({ orderApi: { getMyOrders: mocks.getMyOrders }, FetchError: class extends Error {} }))
vi.mock('@/lib/api/modules/orderApi', () => ({ orderApi: { getMyOrders: mocks.getMyOrders } }))

// 12 orders, newest first: ENU-12 … ENU-1, so ENU-1 is on the second page.
const orders = Array.from({ length: 12 }, (_, i) => ({
  id: 12 - i, orderNumber: `ENU-${12 - i}`, status: 'PENDING', items: [],
  createdAt: `2026-12-${String(12 - i).padStart(2, '0')}T10:00:00Z`,
}))
const scrolled = vi.fn()

beforeEach(() => {
  mocks.getMyOrders.mockResolvedValue({ content: orders })
  window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })
  Element.prototype.scrollIntoView = function () { scrolled(this.textContent) }
})
afterEach(() => { cleanup(); scrolled.mockClear(); window.history.replaceState(null, '', '/') })

describe('link to one order', () => {
  it('opens that order, also when it is on a later page', async () => {
    window.history.replaceState(null, '', accountOrderHref('ENU-1'))
    render(<AccountPage />)
    expect(await screen.findAllByText(/wartet noch auf den Zahlungsabschluss/)).toHaveLength(1)
    expect(screen.getByText('Seite 2 / 2')).toBeTruthy()
    // The scroll runs in an effect, which React may flush after the row is already in the DOM.
    await waitFor(() => expect(scrolled).toHaveBeenCalledWith(expect.stringContaining('ENU-1')))
  })

  it('says so when the order belongs to another account', async () => {
    window.history.replaceState(null, '', accountOrderHref('ENU-99'))
    render(<AccountPage />)
    expect((await screen.findByText(/nicht gefunden/)).textContent).toContain('ENU-99')
  })

  it('shows the overview without a link', async () => {
    render(<AccountPage />)
    expect(await screen.findByText('In der Wunschliste')).toBeTruthy()
    expect(screen.queryByText('Meine Bestellungen')).toBeNull()
  })
})
