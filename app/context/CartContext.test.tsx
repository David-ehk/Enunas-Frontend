import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { CartProvider, useCart } from './CartContext'

const sampleItem = {
  productId: 'p1',
  name: 'Tee',
  brand: 'Brand',
  price: 20,
  currency: 'EUR',
  size: 'M',
  color: { id: 'c1', name: 'Black', hex: '#000' },
  image: '',
}

beforeEach(() => {
  localStorage.clear()
})

describe('CartProvider', () => {
  it('adds an item and exposes count/total', () => {
    const { result } = renderHook(() => useCart(), { wrapper: CartProvider })
    act(() => result.current.addToCart(sampleItem))
    expect(result.current.itemCount).toBe(1)
    expect(result.current.totalPrice).toBe(20)
  })

  it('collapses a duplicate product+size+colour into one line with quantity 2', () => {
    const { result } = renderHook(() => useCart(), { wrapper: CartProvider })
    act(() => result.current.addToCart(sampleItem))
    act(() => result.current.addToCart(sampleItem))
    expect(result.current.cartItems).toHaveLength(1)
    expect(result.current.itemCount).toBe(2)
  })

  it('persists an empty array to localStorage after the last item is removed', () => {
    const { result } = renderHook(() => useCart(), { wrapper: CartProvider })
    act(() => result.current.addToCart(sampleItem))
    const id = result.current.cartItems[0].id
    expect(localStorage.getItem('cart')).not.toBe('[]')

    act(() => result.current.removeFromCart(id))
    expect(result.current.cartItems).toHaveLength(0)
    // The hydration-guard fix: removing the last item must clear storage, not leave a stale cart.
    expect(localStorage.getItem('cart')).toBe('[]')
  })

  it('keeps a cart saved earlier usable: same lines and quantities, and its buttons work', () => {
    const black = { ...sampleItem, id: 'p1-M-0-111', color: { id: '0', name: 'Black', hex: '#000' }, defaultListingId: '1', quantity: 2 }
    const white = { ...sampleItem, id: 'p1-M-1-222', color: { id: '1', name: 'White', hex: '#fff' }, defaultListingId: '2', quantity: 1 }
    localStorage.setItem('cart', JSON.stringify([black, white]))
    const { result } = renderHook(() => useCart(), { wrapper: CartProvider })
    expect(result.current.cartItems).toEqual([black, white])

    act(() => result.current.updateQuantity(black.id, 3))
    act(() => result.current.removeFromCart(white.id))
    expect(result.current.cartItems).toEqual([{ ...black, quantity: 3 }])
  })

  it('joins a listing that an earlier cart holds in two lines', () => {
    const saved = { ...sampleItem, id: 'a', defaultListingId: '1', quantity: 1 }
    localStorage.setItem('cart', JSON.stringify([saved, { ...saved, id: 'b', color: { ...sampleItem.color, id: '51' } }]))
    const { result } = renderHook(() => useCart(), { wrapper: CartProvider })
    expect(result.current.cartItems).toEqual([{ ...saved, quantity: 2 }])
  })
})
