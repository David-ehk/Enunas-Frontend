import type { AdminApiProduct, ApiListing, ApiOrder } from '@/types/api'
import { isRevenueOrder, itemGross, toCents } from './brandRevenue'

/** GET /admin/products has no product-level `sku`; SKUs live on the variants, one per colour. */
export function adminProductSkus(product: AdminApiProduct): string[] {
  return [...new Set((product.variants ?? []).map(v => v.sku).filter((sku): sku is string => !!sku))]
}

export interface AdminProductPrice {
  /** What the cheapest active listing costs now. */
  amount: number
  /** Its strike-through price when on sale. */
  originalAmount: number | null
  /** True when active listings differ in price, so `amount` is only the lowest. */
  varies: boolean
}

/** GET /admin/products has no price either: prices live on the product's listings. */
export function adminProductPrice(listings: ApiListing[]): AdminProductPrice | null {
  const priced = listings
    .filter(l => l.active !== false)
    .map(l => ({
      amount: l.currentPrice ?? l.discountPrice ?? l.price,
      originalAmount: l.originalPrice ?? null,
    }))
    .sort((a, b) => a.amount - b.amount)
  if (priced.length === 0) return null
  return { ...priced[0], varies: priced.some(p => p.amount !== priced[0].amount) }
}

/**
 * Units and gross value sold per product id (as a string). Order items carry no productId, so
 * lines are joined on variantSku. PENDING and CANCELLED orders and cancelled lines don't count.
 * Returns are not subtracted.
 */
export function adminProductSales(
  orders: ApiOrder[],
  products: AdminApiProduct[],
): Map<string, { count: number; revenue: number }> {
  const productBySku = new Map<string, string>()
  for (const p of products) {
    for (const sku of adminProductSkus(p)) productBySku.set(sku, String(p.id))
  }

  const sales = new Map<string, { count: number; revenue: number }>()
  for (const order of orders.filter(isRevenueOrder)) {
    for (const item of order.items ?? []) {
      const productId = productBySku.get(item.variantSku ?? '')
      if (!productId || item.cancellationState === 'CANCELLED') continue
      const prev = sales.get(productId) ?? { count: 0, revenue: 0 }
      sales.set(productId, {
        count:   prev.count + (item.quantity ?? 1),
        revenue: toCents(prev.revenue + itemGross(item)),
      })
    }
  }
  return sales
}
