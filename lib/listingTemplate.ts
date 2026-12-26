import type { CreateListingDto } from '@/lib/api/modules/brandApi'
import type { ApiListing, PriceInputMode } from '@/types/api'

export type ListingTemplate = Omit<CreateListingDto, 'variantId'>

/** Enunas ships only within Germany, so a new price is always for Deutschland. */
export const NEW_LISTING_REGION = 'DE'

const DEFAULT_WEIGHT_GRAMS = 250

export interface ListingPrices { price: number; discountPrice?: number; priceInputMode: PriceInputMode }

/** "No sale" is absent only; a legacy 0 would be rejected when sent back. */
const sale = (v: number | null | undefined) => (v != null && v > 0 ? v : undefined)

/**
 * A stored listing's prices to send back, with the basis they are on. `price`/`discountPrice` are
 * gross, so NET is only possible when a net price is stored; otherwise the gross figures come back
 * with mode GROSS, and VAT is never added a second time.
 */
export function listingPrices(l: ApiListing, preferred: PriceInputMode): ListingPrices {
  if (preferred === 'NET' && l.priceNet != null) {
    return { price: l.priceNet, discountPrice: sale(l.discountPriceNet), priceInputMode: 'NET' }
  }
  return { price: l.price, discountPrice: sale(l.discountPrice), priceInputMode: 'GROSS' }
}

/** Price settings for a new variant: copied from a same-colour variant's listing, else any listing, else null. */
export function listingTemplateFor(
  variant: { color: string },
  variants: { id: number | string; color?: string }[],
  listings: ApiListing[],
): ListingTemplate | null {
  const sameColour = new Set(variants.filter(v => v.color === variant.color).map(v => String(v.id)))
  const source =
    listings.find(l => l.variantId != null && sameColour.has(String(l.variantId))) ?? listings[0]
  if (!source) return null
  const template: ListingTemplate = {
    ...listingPrices(source, source.priceInputMode ?? 'GROSS'),
    currency: source.currency,
    region: NEW_LISTING_REGION,
    dropDate: source.dropDate,
    availableFrom: source.availableFrom,
    availableUntil: source.availableUntil,
  }
  return template
}

/** Weight for a new variant: that of a sibling with the same colour, else 250 g. */
export function newVariantWeight(color: string, variants: { color?: string; weightGrams?: number }[]): number {
  return variants.find(v => v.color === color && v.weightGrams != null)?.weightGrams ?? DEFAULT_WEIGHT_GRAMS
}

export const LISTING_FAILED_MESSAGE = 'Größe angelegt, aber noch nicht im Shop: Preis im Bearbeiten-Bereich setzen'

/** Summary of a batch add that created several sizes; null when everything worked. */
export function batchAddMessage(r: { created: string[]; withoutListing: string[]; createFailed: boolean }): string | null {
  const created = r.created.length > 0 ? `Angelegt: ${r.created.join(', ')}.` : ''
  if (r.createFailed) return ['Variante konnte nicht hinzugefügt werden.', created].filter(Boolean).join(' ')
  if (r.withoutListing.length === 0) return null
  return [created, `Ohne Listing: ${r.withoutListing.join(', ')}.`, LISTING_FAILED_MESSAGE].filter(Boolean).join(' ')
}
