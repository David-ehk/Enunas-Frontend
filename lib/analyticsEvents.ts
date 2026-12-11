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
