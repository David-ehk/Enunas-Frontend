// Pure checkout pricing math, extracted from app/(root)/checkout/page.tsx so it can be unit
// tested in isolation. These functions decide nothing the server doesn't re-verify — the
// backend is the source of truth for money. Keep this free of React / side effects.

/** The backend's GLOBAL_DEFAULT shipping rate, charged once per brand in the order. */
export const STANDARD_SHIPPING = 5

/** deliveryDays: working days until arrival, as the brand set them; absent or null = not set. */
export interface BrandShipping { cost: number; freeShippingThreshold: number | null; deliveryDays?: number | null }

/** What a brand is priced at when its own profile is unknown: the standard rate, no threshold. */
export const DEFAULT_BRAND_SHIPPING: BrandShipping = { cost: STANDARD_SHIPPING, freeShippingThreshold: null }

/**
 * A brand's own flat rate from the public profile, which shows the platform default for a brand
 * without one. The default therefore reads as "not set" (null): the admin form must not turn it
 * into an explicit rate on save.
 */
export function ownShippingCost(publicCost: number): number | null {
  return publicCost === STANDARD_SHIPPING ? null : publicCost
}

export interface BrandShippingLine {
  brand: string
  subtotal: number
  cost: number
  free: boolean
  /** Amount still missing for free shipping; 0 once reached, null when the brand has no threshold. */
  remaining: number | null
}

const cents = (n: number) => Math.round(n * 100) / 100

/**
 * One shipping line per brand in the cart. The brand's own rate applies, and its free-shipping
 * threshold is reached at >= (subtotal equal to the threshold ships free). A brand without a
 * loaded profile falls back to the standard rate and no threshold.
 */
export function brandShippingLines(
  items: { brand: string; price: number; quantity: number }[],
  profiles: Record<string, BrandShipping | undefined>,
): BrandShippingLine[] {
  const subtotals = new Map<string, number>()
  for (const i of items) {
    subtotals.set(i.brand, (subtotals.get(i.brand) ?? 0) + i.price * i.quantity)
  }
  return [...subtotals].map(([brand, raw]) => {
    const subtotal = cents(raw)
    const profile = profiles[brand] ?? DEFAULT_BRAND_SHIPPING
    const threshold = profile.freeShippingThreshold
    const reached = threshold != null && subtotal >= threshold
    const free = reached || profile.cost === 0
    return {
      brand,
      subtotal,
      cost: free ? 0 : profile.cost,
      free,
      remaining: threshold == null ? null : reached ? 0 : cents(threshold - subtotal),
    }
  })
}

export interface ShippingEstimate { lines: BrandShippingLine[]; total: number }

/**
 * Pre-address estimate only. The backend prices shipping per brand and POST /orders/preview is
 * the authoritative answer the moment an address exists. Lines are per brand (own rate and
 * optional free-shipping threshold); a brand whose profile has not loaded counts at the standard
 * rate, so a multi-brand cart does not jump from one shipping line to several at checkout.
 */
export function shippingEstimate(
  items: { brand: string; price: number; quantity: number }[],
  profiles: Record<string, BrandShipping | undefined>,
): ShippingEstimate {
  const lines = brandShippingLines(items, profiles)
  return { lines, total: cents(lines.reduce((sum, l) => sum + l.cost, 0)) }
}

/**
 * The price pair for one listing, i.e. one product variant.
 *
 * The backend now computes this pair itself and returns it as currentPrice/originalPrice, with
 * the same convention as ProductResponseDto: originalPrice non-null IS the "on sale" signal.
 * That is the authority — it owns the rule, including anything the client cannot see (the
 * availableFrom/availableUntil and dropDate windows the listing also carries).
 *
 * The local fallback below only runs when a response predates those fields. It mirrors
 * ProductListing.getCurrentPrice(): a discountPrice counts only when present AND greater than
 * zero, because a zero discount is not a sale and would otherwise charge nothing.
 *
 * Either way both numbers come from the SAME listing row. The pairing hazard lives in
 * aggregating across listings — for that case use the product-level price/originalPrice.
 */
export function listingPriceView(
  listing: {
    price: number
    discountPrice?: number | null
    currentPrice?: number
    originalPrice?: number | null
  },
): { current: number; original: number | null } {
  const { price, discountPrice, currentPrice, originalPrice } = listing

  if (currentPrice != null) {
    return { current: currentPrice, original: originalPrice ?? null }
  }

  if (discountPrice != null && discountPrice > 0) {
    return { current: discountPrice, original: price }
  }
  return { current: price, original: null }
}
