import type { CreateListingDto } from '@/lib/api/modules/brandApi'
import type { ApiListing } from '@/types/api'

export type ListingTemplate = Omit<CreateListingDto, 'variantId'>

const DEFAULT_WEIGHT_GRAMS = 250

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
    price: source.price,
    priceInputMode: source.priceInputMode ?? 'GROSS',
    discountPrice: source.discountPrice,
    currency: source.currency,
    region: source.region,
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
