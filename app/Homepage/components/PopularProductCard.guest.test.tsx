import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { WishlistProvider } from '@/app/context/WishlistContext'
import PopularProductCard from './PopularProductCard'

const push = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn() }),
}))
vi.mock('@/app/context/AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: false }),
}))

beforeEach(() => {
  localStorage.clear()
  window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia
})

describe('favourites without a login', () => {
  it('saves for a guest instead of sending them to the login', () => {
    render(
      <WishlistProvider>
        <PopularProductCard id="p1" imgURL="/img.jpg" brandName="Acme" productName="The Jacket" price="50,00 €" href="/bekleidung/acme/the-jacket" colours={[]} createdAt={new Date()} />
      </WishlistProvider>,
    )
    fireEvent.click(screen.getByLabelText('Zu Favoriten hinzufügen'))
    expect(push).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Von Favoriten entfernen')).toBeTruthy()
    expect(localStorage.getItem('enunas_wishlist')).toContain('The Jacket')
  })
})
