import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import CardQuickAdd from './CardQuickAdd'
import type { ApiProduct } from '@/types/api'

const addToCart = vi.fn()
vi.mock('@/app/context/CartContext', () => ({ useCart: () => ({ cartItems: [], addToCart }) }))
vi.mock('@/lib/api', () => ({
  productApi: {
    getListings: async () => [
      { id: 11, variantColor: 'Black', variantSize: 'M' },
      { id: 12, variantColor: 'Black', variantSize: 'L' },
    ],
  },
}))

const product = {
  id: '7', name: 'Track Jacket', brandName: 'Acme', slug: 'track-jacket', price: 89, available: true,
  preview: false, images: [], colours: [], catalogue: [], sizes: [],
  variants: [
    { color: 'Black', size: 'M', stockQuantity: 2 },
    { color: 'Black', size: 'L', stockQuantity: 1 },
    { color: 'Black', size: 'XL', stockQuantity: 0 },
  ],
} as unknown as ApiProduct

function openSheet() {
  render(<CardQuickAdd product={product} href="/bekleidung/acme/track-jacket" />)
  fireEvent.click(screen.getByRole('button', { name: 'Track Jacket schnell hinzufügen' }))
}

beforeEach(() => addToCart.mockClear())

describe('CardQuickAdd sheet', () => {
  it('opens with the sizes as buttons, adding nothing yet', async () => {
    openSheet()

    expect(screen.getByRole('button', { name: 'M' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'In den Warenkorb' })).not.toBeInTheDocument()
    await new Promise(r => setTimeout(r, 0))
    expect(addToCart).not.toHaveBeenCalled()
  })

  // Requirement changed: the sizes appear on the bottom of the card's photo, not in a page-wide popup.
  it('shows the sizes on the card itself, not in a dialog over the page', () => {
    openSheet()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Größe für Track Jacket' })).toContainElement(screen.getByRole('button', { name: 'M' }))
  })

  // Requirement changed: no close button; the sizes disappear by themselves after 10 seconds.
  it('has no close button and closes with Escape or after 10 seconds, adding nothing', () => {
    vi.useFakeTimers()
    try {
      openSheet()
      expect(screen.queryByRole('button', { name: 'Größenauswahl schließen' })).not.toBeInTheDocument()
      fireEvent.keyDown(screen.getByRole('group', { name: 'Größe für Track Jacket' }), { key: 'Escape' })
      expect(screen.queryByRole('button', { name: 'M' })).not.toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: 'Track Jacket schnell hinzufügen' }))
      act(() => { vi.advanceTimersByTime(9_000) })
      expect(screen.getByRole('button', { name: 'M' })).toBeInTheDocument()
      act(() => { vi.advanceTimersByTime(1_500) })
      expect(screen.queryByRole('button', { name: 'M' })).not.toBeInTheDocument()
      expect(addToCart).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('adds the tapped size at once, and closes', async () => {
    openSheet()
    fireEvent.click(screen.getByRole('button', { name: 'M' }))

    await waitFor(() => expect(screen.queryByRole('button', { name: 'M' })).not.toBeInTheDocument())
    expect(addToCart).toHaveBeenCalledTimes(1)
    expect(addToCart).toHaveBeenCalledWith(expect.objectContaining({ size: 'M', defaultListingId: '11' }))
  })

  it('does not let a sold-out size be bought', () => {
    openSheet()
    expect(screen.getByRole('button', { name: 'XL, ausverkauft' })).toBeDisabled()
  })
})
