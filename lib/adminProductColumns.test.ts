import { describe, it, expect } from 'vitest'
import { adminProductSkus, adminProductPrice, adminProductSales, brandProductSales } from './adminProductColumns'
import type { AdminApiProduct, ApiListing, ApiOrder, ApiOrderItem } from '@/types/api'

// GET /admin/products sends no product-level sku, only per-variant ones.
const product = (id: unknown, skus: string[]) =>
  ({ id, variants: skus.map((sku, i) => ({ id: String(i), sku })) }) as unknown as AdminApiProduct

const listing = (price: number, extra: Partial<ApiListing> = {}) =>
  ({ price, active: true, ...extra }) as ApiListing

const item = (variantSku: string, quantity: number, lineTotal: number, extra: Partial<ApiOrderItem> = {}) =>
  ({ id: variantSku, variantSku, quantity, lineTotal, ...extra }) as ApiOrderItem

const order = (status: string, items: ApiOrderItem[]) => ({ status, items }) as unknown as ApiOrder

describe('adminProductSkus', () => {
  it('lists each variant SKU once, since sizes of one colour share it', () => {
    expect(adminProductSkus(product(1, ['WHITE1', 'BLACK1', 'BLACK1']))).toEqual(['WHITE1', 'BLACK1'])
  })
})

describe('adminProductPrice', () => {
  it('takes the cheapest active listing and what it costs now', () => {
    const listings = [
      listing(99.95),
      listing(89.95, { currentPrice: 69.95, originalPrice: 89.95 }),
      listing(10, { active: false }),
    ]
    expect(adminProductPrice(listings)).toEqual({ amount: 69.95, originalAmount: 89.95, varies: true })
  })

  it('is null without an active listing', () => {
    expect(adminProductPrice([])).toBeNull()
  })
})

describe('adminProductSales', () => {
  it('counts paid, uncancelled lines per product by variant SKU', () => {
    // The live API sends numeric product ids and no productId on order items.
    const sales = adminProductSales(
      [
        order('DELIVERED', [item('AAA', 2, 139.9), item('BBB', 1, 59.95)]),
        order('PAID', [item('AAA2', 1, 69.95), item('AAA', 1, 69.95, { cancellationState: 'CANCELLED' })]),
        order('PENDING', [item('AAA', 5, 349.75)]),
        order('CANCELLED', [item('AAA', 5, 349.75)]),
      ],
      [product(30, ['AAA', 'AAA2']), product(32, ['BBB']), product(24, ['CCC'])],
    )
    expect(sales.get('30')).toEqual({ count: 3, revenue: 209.85 })
    expect(sales.get('32')).toEqual({ count: 1, revenue: 59.95 })
    expect(sales.get('24')).toBeUndefined()
  })
})

describe('brandProductSales', () => {
  const products = [product(30, ['AAA']), product(32, ['BBB'])]
  const sold = (skus: string[], brandIds: number[]) =>
    ({ ...order('PAID', skus.map(sku => item(sku, 1, 10))), shippingSnapshots: brandIds.map(brandId => ({ brandId })) }) as ApiOrder

  it('has the sales per product when every line of the brand matches a product', () => {
    expect(brandProductSales([sold(['AAA', 'BBB'], [7, 8]), sold(['GONE'], [8])], products, 7)?.get('30')).toEqual({ count: 1, revenue: 10 })
  })

  it('is null when a line that may be the brand\'s matches no product, never too low', () => {
    expect(brandProductSales([sold(['AAA'], [7]), sold(['GONE'], [7])], products, 7)).toBeNull()
    expect(brandProductSales([sold(['GONE'], [])], products, 7)).toBeNull()
  })

  it('is null when the page of orders is full, because older sales may be missing', () => {
    const orders = Array.from({ length: 100 }, () => sold(['AAA'], [7]))
    expect(brandProductSales(orders, products, 7)).toBeNull()
    expect(brandProductSales(orders.slice(1), products, 7)?.get('30')?.count).toBe(99)
  })
})
