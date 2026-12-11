import { describe, it, expect } from 'vitest'
import { brandShippingLines, shippingEstimate, listingPriceView, STANDARD_SHIPPING, DEFAULT_BRAND_SHIPPING, ownShippingCost } from './pricing'

describe('shippingEstimate without profiles', () => {
  const total = (items: { brand: string; price: number; quantity: number }[]) => shippingEstimate(items, {}).total
  const it1 = (brand: string) => ({ brand, price: 10, quantity: 1 })

  it('matches the backend GLOBAL_DEFAULT rate (5.00 per brand in order snapshots, 14 Sep 2026)', () => {
    expect(STANDARD_SHIPPING).toBe(5)
  })

  it('charges one rate per brand, like the backend does', () => {
    // ENS-2026-4L7JX2: 3 items from 2 brands was priced 2 × 5.00 at checkout, while the
    // old flat estimate showed a single 4.99 line until the address was confirmed.
    const cart = [it1('Claude Testmarke 0109'), it1('Claude Testmarke 0109B'), it1('Claude Testmarke 0109B')]
    expect(total(cart)).toBe(10)
  })

  it('charges a single rate for several items from the same brand', () => {
    expect(total([it1('A'), it1('A')])).toBe(STANDARD_SHIPPING)
  })

  it('charges nothing for an empty cart', () => {
    expect(total([])).toBe(0)
  })
})

describe('listingPriceView', () => {
  it('prefers the server-computed pair when the backend sends one', () => {
    expect(listingPriceView({ price: 149.95, discountPrice: 119.95, currentPrice: 119.95, originalPrice: 149.95 }))
      .toEqual({ current: 119.95, original: 149.95 })
    expect(listingPriceView({ price: 99.95, currentPrice: 99.95, originalPrice: null }))
      .toEqual({ current: 99.95, original: null })
  })

  it('lets the server pair win even where the local rule would disagree', () => {
    // The backend can see things the client cannot — availableFrom/Until and dropDate windows —
    // so a discountPrice that is set but not currently in effect must not resurrect a sale.
    expect(listingPriceView({ price: 149.95, discountPrice: 119.95, currentPrice: 149.95, originalPrice: null }))
      .toEqual({ current: 149.95, original: null })
  })

  it('treats a positive discountPrice as the sale, striking the listing price', () => {
    expect(listingPriceView({ price: 149.95, discountPrice: 119.95 }))
      .toEqual({ current: 119.95, original: 149.95 })
  })

  it('is not a sale without a discountPrice', () => {
    expect(listingPriceView({ price: 89.95 })).toEqual({ current: 89.95, original: null })
    expect(listingPriceView({ price: 89.95, discountPrice: null }))
      .toEqual({ current: 89.95, original: null })
  })

  it('does not treat a zero discount as a sale', () => {
    // Mirrors ProductListing.getCurrentPrice(): without the > 0 test this would charge €0,00
    // and strike the real price through.
    expect(listingPriceView({ price: 89.95, discountPrice: 0 }))
      .toEqual({ current: 89.95, original: null })
  })
})

describe('brandShippingLines', () => {
  const item = (brand: string, price: number, quantity = 1) => ({ brand, price, quantity })

  it('charges the rate below the threshold and reports the remainder', () => {
    const [l] = brandShippingLines([item('A', 99.99)], { A: { cost: 5, freeShippingThreshold: 100 } })
    expect(l).toEqual({ brand: 'A', subtotal: 99.99, cost: 5, free: false, remaining: 0.01 })
  })

  it('is free when the subtotal equals the threshold', () => {
    const [l] = brandShippingLines([item('A', 100)], { A: { cost: 5, freeShippingThreshold: 100 } })
    expect(l).toMatchObject({ cost: 0, free: true, remaining: 0 })
  })

  it('is free above the threshold', () => {
    const [l] = brandShippingLines([item('A', 60, 2)], { A: { cost: 5, freeShippingThreshold: 100 } })
    expect(l).toMatchObject({ subtotal: 120, cost: 0, free: true })
  })

  it('has no remainder without a threshold', () => {
    const [l] = brandShippingLines([item('A', 500)], { A: { cost: 4.5, freeShippingThreshold: null } })
    expect(l).toMatchObject({ cost: 4.5, free: false, remaining: null })
  })

  it('is free when the brand rate is 0', () => {
    const [l] = brandShippingLines([item('A', 10)], { A: { cost: 0, freeShippingThreshold: null } })
    expect(l).toMatchObject({ cost: 0, free: true, remaining: null })
  })

  it('evaluates each brand against its own threshold', () => {
    const lines = brandShippingLines(
      [item('A', 120), item('B', 30), item('B', 20)],
      { A: { cost: 5, freeShippingThreshold: 100 }, B: { cost: 6, freeShippingThreshold: 100 } },
    )
    expect(lines).toEqual([
      { brand: 'A', subtotal: 120, cost: 0, free: true, remaining: 0 },
      { brand: 'B', subtotal: 50, cost: 6, free: false, remaining: 50 },
    ])
  })

  it('falls back to 5 without threshold when a profile is missing', () => {
    const [l] = brandShippingLines([item('A', 500)], {})
    expect(l).toMatchObject({ cost: 5, free: false, remaining: null })
  })
})

describe('shippingEstimate with profiles', () => {
  it('sums the per-brand line costs', () => {
    const items = [{ brand: 'A', price: 120, quantity: 1 }, { brand: 'B', price: 20, quantity: 1 }]
    const { lines, total } = shippingEstimate(items, {
      A: { cost: 5, freeShippingThreshold: 100 }, B: { cost: 6, freeShippingThreshold: null },
    })
    expect(total).toBe(6)
    expect(lines.map(l => l.brand)).toEqual(['A', 'B'])
  })
})

describe('DEFAULT_BRAND_SHIPPING', () => {
  it('is the standard rate with no free-shipping threshold, and is what an unloaded brand is priced at', () => {
    expect(DEFAULT_BRAND_SHIPPING).toEqual({ cost: STANDARD_SHIPPING, freeShippingThreshold: null })
    const [line] = brandShippingLines([{ brand: 'X', price: 1000, quantity: 1 }], {})
    expect(line.cost).toBe(STANDARD_SHIPPING)
    expect(line.remaining).toBeNull()
  })
})

describe('ownShippingCost', () => {
  // The public profile reports the platform default (5,00) for a brand with no rate of its own, so
  // a 5,00 there cannot be told from an explicit rate. It reads as "not set"; saving it as a flat
  // rate would pin the brand to 5,00 if the platform default ever changes.
  it('reads the platform default as not set, and any other rate as the brand\'s own', () => {
    expect(ownShippingCost(5)).toBeNull()
    expect(ownShippingCost(0)).toBe(0)
    expect(ownShippingCost(7.5)).toBe(7.5)
  })
})
