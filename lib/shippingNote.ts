import { formatEuro } from './format'
import type { BrandShipping } from './pricing'

/** The shipping part of the price line (PAngV §6): the brand's rate for one item at this price. */
export function shippingNote(shipping: BrandShipping | undefined, price: number): string {
  if (!shipping) return 'zzgl. Versandkosten'
  const threshold = shipping.freeShippingThreshold
  if (shipping.cost === 0 || (threshold != null && price >= threshold)) return 'versandkostenfrei'
  const rate = `zzgl. ${formatEuro(shipping.cost)} Versand`
  return threshold == null ? rate : `${rate}, ab ${formatEuro(threshold)} versandkostenfrei`
}
