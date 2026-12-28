// Adding a piece straight from a cart drawer row. The cart line must match what the product page
// builds, otherwise the same piece ends up on two lines.
import { colourwayCoverImage } from './colourwayImage'
import { isSizeUnavailable } from './sizeAvailability'
import { generateSlug } from './product'
import { listingPriceView } from './pricing'
import { FetchError } from './api/fetcher'
import { findLine } from './cart-logic'
import { sortSizes } from './sizeOrder'
import type { ApiProduct, ApiListing } from '@/types/api'
import type { CartItem } from '@/app/context/CartContext'

type NewLine = Omit<CartItem, 'id' | 'quantity'>

export type QuickAddResult = { status: 'added' | 'login' | 'atLimit' | 'failed' }

const unique = (values: string[]) => [...new Set(values)]

export function variantColours(p: ApiProduct): string[] {
  return unique((p.variants ?? []).map(v => v.color))
}

export function sizeChoices(p: ApiProduct, colour: string): { size: string; unavailable: boolean }[] {
  const variants = p.variants ?? []
  return sortSizes(unique(variants.map(v => v.size))).map(size => ({
    size,
    unavailable: isSizeUnavailable(variants.find(v => v.color === colour && v.size === size), !!p.preview),
  }))
}

/** The colour a favourite is added in: the one in its saved link, else the first with stock. */
export function savedColour(p: ApiProduct, href: string): string | undefined {
  const colours = variantColours(p)
  const wanted = new URLSearchParams(href.split('?')[1]).get('color')?.toLowerCase()
  return colours.find(c => c.toLowerCase() === wanted)
    ?? colours.find(c => sizeChoices(p, c).some(s => !s.unavailable))
    ?? colours[0]
}

/**
 * The colourway a suggestion offers, with its photo: the one the first photo shows. When that one
 * is sold out or unknown, the first colour with stock, shown with its own photo.
 */
export function pictureChoice(p: ApiProduct): { colour: string; image: string } {
  const first = p.images[0] ?? ''
  const buyable = (c: string) => sizeChoices(p, c).some(s => !s.unavailable)
  const shownId = p.imageObjects?.find(i => i.url === first)?.productColorId
  const shown = shownId != null ? p.variants?.find(v => v.colorId === shownId)?.color : undefined
  if (shown && buyable(shown)) return { colour: shown, image: first }

  const colours = variantColours(p)
  const colour = colours.find(buyable) ?? colours[0] ?? ''
  const colorId = p.variants?.find(v => v.color === colour)?.colorId ?? null
  return { colour, image: colourwayCoverImage(p.imageObjects, colorId, first) }
}

export function buildCartLine(
  p: ApiProduct,
  colour: string,
  size: string,
  listings: ApiListing[],
): NewLine | null {
  const listing = listings.find(l => l.variantColor === colour && l.variantSize === size)
  const variant = p.variants?.find(v => v.color === colour && v.size === size)
  if (!listing || !variant) return null

  return {
    productId: String(p.id),
    name: p.name,
    brand: p.brandName,
    price: listingPriceView(listing).current,
    currency: p.currency ?? 'EUR',
    size,
    color: {
      // The product page identifies a colour by its position. The cart does not: see findLine.
      id: String(variantColours(p).indexOf(colour)),
      name: colour,
      hex: p.colours.find(c => c.name === colour)?.hex ?? '#999999',
    },
    image: colourwayCoverImage(p.imageObjects, variant.colorId ?? null, p.images[0] ?? ''),
    defaultListingId: String(listing.id),
    stockQuantity: variant.stockQuantity,
    productPath: `/bekleidung/${generateSlug(p.brandName)}/${p.slug}`,
  }
}

export async function quickAdd({
  product,
  colour,
  size,
  cartItems,
  getListings,
  addToCart,
}: {
  product: ApiProduct
  colour: string
  size: string
  cartItems: CartItem[]
  getListings: (productId: string) => Promise<ApiListing[]>
  addToCart: (line: NewLine) => void
}): Promise<QuickAddResult> {
  let listings: ApiListing[]
  try {
    listings = await getListings(String(product.id))
  } catch (err) {
    return { status: err instanceof FetchError && err.status === 401 ? 'login' : 'failed' }
  }

  const line = buildCartLine(product, colour, size, listings)
  if (!line) return { status: 'failed' }

  const held = findLine(cartItems, line)
  if (held && line.stockQuantity !== undefined && held.quantity >= line.stockQuantity) {
    return { status: 'atLimit' }
  }

  addToCart(line)
  return { status: 'added' }
}
