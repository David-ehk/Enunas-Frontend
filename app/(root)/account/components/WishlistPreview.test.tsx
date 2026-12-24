import { it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { WishlistProvider, useWishlist } from '@/app/context/WishlistContext'
import WishlistPreview from './WishlistPreview'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), prefetch: vi.fn() }) }))
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: false }) }))
vi.mock('@/app/context/CartContext', () => ({ useCart: () => ({ cartItems: [], addToCart: vi.fn() }) }))

const item = {
  id: '7', imgURL: '/a.jpg', brandName: 'Acme', productName: 'Track Jacket', price: '89,00 €',
  href: '/bekleidung/acme/track-jacket', colours: [], createdAt: new Date('2020-01-01'),
}

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
})

function Page() {
  const { toggle, isSaved } = useWishlist()
  return <><button onClick={() => toggle(item)}>merken</button><p>{isSaved('7') ? 'gemerkt' : 'nicht gemerkt'}</p><WishlistPreview items={[item]} /></>
}

it('takes a piece off the list with its heart', () => {
  render(<WishlistProvider><Page /></WishlistProvider>)
  fireEvent.click(screen.getByText('merken'))
  fireEvent.click(screen.getByRole('button', { name: 'Von Favoriten entfernen' }))
  expect(screen.getByText('nicht gemerkt')).toBeTruthy()
})
