import { beforeEach, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import ProductDetails from './ProductDetails'
import type { Product } from '../types/product'

// The cart must show what the chosen size costs, not the cheapest price of the product.

const cart = vi.hoisted(() => ({ addToCart: vi.fn(), openCart: vi.fn() }))
const products = vi.hoisted(() => ({ getListings: vi.fn(), getById: vi.fn(), getBySlug: vi.fn() }))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/lib/api', async (load) => ({ ...(await load<object>()), productApi: products }))
vi.mock('@/lib/api/modules/publicBrandApi', () => ({ publicBrandApi: { getShippingOrNull: async () => null } }))
vi.mock('@/app/context/CartContext', () => ({ useCart: () => ({ cartItems: [], ...cart }) }))
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true }) }))
vi.mock('@/app/context/WishlistContext', () => ({ useWishlist: () => ({ isSaved: () => false, toggle: vi.fn() }) }))
vi.mock('@/hooks/use-pdp-snap', () => ({
  usePdpSnap: () => ({ atTop: true, scrollToStop: vi.fn(), scrollToTop: vi.fn(), showPhoto: vi.fn() }),
}))
vi.mock('./ImageGallery', () => ({ default: () => null }))
vi.mock('./StickyAddToCart', () => ({ default: () => null }))

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} })
})

it('puts the price of the chosen listing into the cart', async () => {
  const product = {
    id: 7, name: 'Mantel', brandName: 'Acme', slug: 'mantel', category: 'Mäntel', description: '', images: [],
    variants: [{ id: 2, color: 'Black', size: 'L', sku: 'S', stockQuantity: 3, weightGrams: 1 }],
  } as unknown as Product
  products.getListings.mockResolvedValue([{ id: '12', variantColor: 'Black', variantSize: 'L', price: 150, currentPrice: 120, originalPrice: 150 }])
  render(
    <ProductDetails product={product} price={100} currency="EUR" available brandSlug="acme" productSlug="mantel"
      colorHexMap={{}} productId="7" preview={false} />,
  )
  await act(async () => {})
  fireEvent.click(screen.getAllByRole('button', { name: /Zum Warenkorb hinzufügen/ })[0])
  expect(cart.addToCart).toHaveBeenCalledWith(expect.objectContaining({ defaultListingId: '12', price: 120 }))
})
