// What the "+" on a product card offers. Adding itself goes through lib/quickAdd, like the cart rows.
import { isSoldOut } from './cartSuggestions'
import { savedColour, sizeChoices, variantColours } from './quickAdd'
import type { ApiProduct } from '@/types/api'

export function cardQuickAdd(p: ApiProduct, href = '') {
  if (p.preview || !p.available || isSoldOut(p)) return null

  // The colour in the card's link (one card per colour), else the first colour with stock.
  const colour = savedColour(p, href)
  if (!colour) return null

  const sizes = sizeChoices(p, colour)
  if (sizes.every(s => s.unavailable)) return null

  return { colour, sizes, manyColours: variantColours(p).length > 1 }
}
