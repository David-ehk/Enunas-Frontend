import { describe, it, expect } from 'vitest'
import { cartItemCount, cartTotal, cartDedupKey, addItem, mergeSameListing, updateQty, removeItem } from './cart-logic'
import type { CartItem } from '@/app/context/CartContext'

function line(overrides: Partial<CartItem> = {}): CartItem {
  return {
    id: 'l1',
    productId: 'p1',
    name: 'Tee',
    brand: 'Brand',
    price: 20,
    currency: 'EUR',
    size: 'M',
    color: { id: 'c1', name: 'Black', hex: '#000' },
    image: '',
    quantity: 1,
    ...overrides,
  }
}

const newItem = (o: Partial<Omit<CartItem, 'id' | 'quantity'>> = {}): Omit<CartItem, 'id' | 'quantity'> => {
  const { id: _id, quantity: _q, ...rest } = line(o as Partial<CartItem>)
  void _id; void _q
  return rest
}

describe('cartItemCount / cartTotal', () => {
  it('sums quantities and price×quantity', () => {
    const items = [line({ id: 'a', price: 20, quantity: 2 }), line({ id: 'b', price: 5, quantity: 3 })]
    expect(cartItemCount(items)).toBe(5)
    expect(cartTotal(items)).toBe(20 * 2 + 5 * 3)
  })

  it('is 0 for an empty cart', () => {
    expect(cartItemCount([])).toBe(0)
    expect(cartTotal([])).toBe(0)
  })
})

describe('cartDedupKey', () => {
  it('keys on product + size + colour id', () => {
    expect(cartDedupKey({ productId: 'p1', size: 'M', color: { id: 'c1', name: 'x', hex: '#000' } }))
      .toBe('p1-M-c1')
  })

  it('uses "default" when colour is absent', () => {
    expect(cartDedupKey({ productId: 'p1', size: 'M', color: undefined })).toBe('p1-M-default')
  })
})

describe('addItem', () => {
  it('appends a new line with a deterministic id (injected suffix)', () => {
    const result = addItem([], newItem(), () => 'X')
    expect(result).toHaveLength(1)
    expect(result[0].id).toBe('p1-M-c1-X')
    expect(result[0].quantity).toBe(1)
  })

  it('increments quantity when the same product+size+colour is added again', () => {
    const first = addItem([], newItem(), () => 'X')
    const second = addItem(first, newItem(), () => 'Y')
    expect(second).toHaveLength(1)
    expect(second[0].quantity).toBe(2)
  })

  it('keeps distinct lines for different size or colour', () => {
    const a = addItem([], newItem({ size: 'M' }), () => 'X')
    const b = addItem(a, newItem({ size: 'L' }), () => 'Y')
    expect(b).toHaveLength(2)
  })
})

describe('updateQty / removeItem', () => {
  it('updates a line quantity', () => {
    const items = [line({ id: 'a', quantity: 1 })]
    expect(updateQty(items, 'a', 4)[0].quantity).toBe(4)
  })

  it('removes the line when quantity drops to 0 or below', () => {
    const items = [line({ id: 'a' }), line({ id: 'b' })]
    expect(updateQty(items, 'a', 0).map(i => i.id)).toEqual(['b'])
    expect(updateQty(items, 'a', -1).map(i => i.id)).toEqual(['b'])
  })

  it('removeItem drops the matching line', () => {
    const items = [line({ id: 'a' }), line({ id: 'b' })]
    expect(removeItem(items, 'a').map(i => i.id)).toEqual(['b'])
  })
})

describe('stock limits', () => {
  it('refuses to add an item with zero stock', () => {
    expect(addItem([], newItem({ stockQuantity: 0 }), () => 'X')).toEqual([])
  })

  it('does not bump an existing line past available stock', () => {
    const one = addItem([], newItem({ stockQuantity: 1 }), () => 'X')
    const two = addItem(one, newItem({ stockQuantity: 1 }), () => 'Y')
    expect(two).toHaveLength(1)
    expect(two[0].quantity).toBe(1)
  })

  it('adds normally when stock is unknown', () => {
    expect(addItem([], newItem(), () => 'X')).toHaveLength(1)
  })

  it('clamps updateQty at available stock', () => {
    const one = addItem([], newItem({ stockQuantity: 2 }), () => 'X')
    expect(updateQty(one, one[0].id, 9)[0].quantity).toBe(2)
  })
})

describe('which line an added item belongs to', () => {
  const black = { id: '0', name: 'Black', hex: '#000' }
  const white = { id: '0', name: 'White', hex: '#fff' }
  const saved = line({ color: black, defaultListingId: '1' })

  it('adds a second colour as its own line, also when it now has the position of the first', () => {
    const result = addItem([saved], newItem({ color: white, defaultListingId: '2' }), () => 'X')
    expect(result.map(i => [i.color?.name, i.defaultListingId, i.quantity])).toEqual([['Black', '1', 1], ['White', '2', 1]])
  })

  it('raises the same listing, whatever position or name its colour has now', () => {
    for (const color of [{ ...black, id: '7' }, { ...black, name: 'Onyx' }]) {
      const result = addItem([saved], newItem({ color, defaultListingId: '1' }), () => 'X')
      expect(result.map(i => [i.id, i.quantity])).toEqual([['l1', 2]])
    }
  })

  it('raises the line of the same colour and size when its listing was replaced, and buys the new one', () => {
    const result = addItem([saved], newItem({ color: black, defaultListingId: '9', price: 25 }), () => 'X')
    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({ id: 'l1', quantity: 2, defaultListingId: '9', price: 25 })
  })

  it('keeps the known listing when the added item has none', () => {
    const result = addItem([saved], newItem({ color: black, price: 99 }), () => 'X')
    expect(result).toEqual([{ ...saved, quantity: 2 }])
  })
})

describe('mergeSameListing', () => {
  it('joins the lines of one listing with all their pieces and leaves every other line as it was', () => {
    const a = line({ id: 'a', defaultListingId: '1', quantity: 2 })
    const other = line({ id: 'b', defaultListingId: '2', quantity: 3 })
    const again = line({ id: 'c', defaultListingId: '1', quantity: 1 })
    const old = [line({ id: 'd' }), line({ id: 'e' })] // saved without a listing
    expect(mergeSameListing([a, other, again, ...old])).toEqual([{ ...a, quantity: 3 }, other, ...old])
  })
})
