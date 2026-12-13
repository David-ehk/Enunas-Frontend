import { describe, it, expect } from 'vitest'
import { searchEvent, addToCartEvent, productViewEvent, orderEvent } from './analyticsEvents'

describe('searchEvent', () => {
  it('trims and lowercases the term and reports the result count', () => {
    expect(searchEvent('  Weißes KLEID ', 4)).toEqual({ term: 'weißes kleid', result_count: 4 })
  })

  it('truncates the term to 100 characters', () => {
    const e = searchEvent('a'.repeat(150), 0)
    expect(e?.term).toHaveLength(100)
  })

  it('returns null for an empty or whitespace-only term', () => {
    expect(searchEvent('', 3)).toBeNull()
    expect(searchEvent('   ', 3)).toBeNull()
  })
})

describe('addToCartEvent', () => {
  it('maps the item to anonymous fields with a slugged brand', () => {
    expect(
      addToCartEvent({ productId: 'p-1', brand: 'Müller & Söhne', price: 89.9, size: 'M' }),
    ).toEqual({ product_id: 'p-1', brand_slug: 'mueller-soehne', price: 89.9, size: 'M' })
  })
})

describe('funnel events (ISS-0050)', () => {
  it('product view carries no personal data', () => {
    expect(productViewEvent({ productId: '7', brand: 'Müller & Söhne', price: 89.9 }))
      .toEqual({ product_id: '7', brand_slug: 'mueller-soehne', price: 89.9 })
  })

  it('checkout and purchase carry only value and item count', () => {
    expect(orderEvent(120.5, 3)).toEqual({ value: 120.5, item_count: 3 })
  })
})
