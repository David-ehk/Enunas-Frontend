import posthog from 'posthog-js'
import { generateSlug } from '@/lib/product'

const MAX_TERM_LENGTH = 100

export function searchEvent(
  term: string,
  resultCount: number,
): { term: string; result_count: number } | null {
  const clean = term.trim().toLowerCase().slice(0, MAX_TERM_LENGTH)
  if (!clean) return null
  return { term: clean, result_count: resultCount }
}

export function addToCartEvent(item: {
  productId: string
  brand: string
  price: number
  size: string
}): { product_id: string; brand_slug: string; price: number; size: string } {
  return {
    product_id: item.productId,
    brand_slug: generateSlug(item.brand),
    price: item.price,
    size: item.size,
  }
}

export function productViewEvent(p: { productId: string; brand: string; price: number }) {
  return { product_id: p.productId, brand_slug: generateSlug(p.brand), price: p.price }
}

/** Checkout start and purchase. No order number: it would tie the event to a person. */
export function orderEvent(value: number, itemCount: number) {
  return { value, item_count: itemCount }
}

/** Anonymous event capture; a no-op when PostHog is not loaded (no key in dev/tests). */
function capture(name: string, props: Record<string, unknown>): void {
  if (typeof window === 'undefined') return
  if (!posthog.__loaded) return
  posthog.capture(name, props)
}

export function trackSearch(term: string, resultCount: number): void {
  const ev = searchEvent(term, resultCount)
  if (ev) capture('search', ev)
}

export function trackAddToCart(item: Parameters<typeof addToCartEvent>[0]): void {
  capture('add_to_cart', addToCartEvent(item))
}

export function trackProductView(p: Parameters<typeof productViewEvent>[0]): void {
  capture('product_view', productViewEvent(p))
}

export function trackBeginCheckout(value: number, itemCount: number): void {
  capture('begin_checkout', orderEvent(value, itemCount))
}

export function trackPurchase(value: number, itemCount: number): void {
  capture('purchase', orderEvent(value, itemCount))
}
