import { formatEuro } from './format'
import type { BrandShipping } from './pricing'

/**
 * Shipping text on the product page (PAngV §6), for one item at this price.
 * atPrice stands next to the price and only announces free shipping; costs stand with the arrival date.
 */
export function shippingLines(shipping: BrandShipping | undefined, price: number): { atPrice: string | null; atArrival: string | null } {
  if (!shipping) return { atPrice: null, atArrival: 'zzgl. Versandkosten' }
  const { cost, freeShippingThreshold: threshold } = shipping
  if (cost === 0 || (threshold != null && price >= threshold)) return { atPrice: 'versandkostenfrei', atArrival: null }
  const rate = `Versand ${formatEuro(cost)}`
  return { atPrice: null, atArrival: threshold == null ? rate : `${rate}, ab ${formatEuro(threshold)} versandkostenfrei` }
}
