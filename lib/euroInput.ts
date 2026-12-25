export const EURO_INPUT_ERROR = 'Diesen Betrag können wir nicht eindeutig lesen. Schreib ihn so: 1299,00 oder 1.299,00.'

// Thousands in groups of three, split by dots or by spaces: 1.299 / 1.299,00 / 1 299,00
const GROUPED = /^[1-9]\d{0,2}([.\s])\d{3}(?:\1\d{3})*(?:,\d{1,2})?$/
// No grouping, comma or dot before the cents: 1299 / 1299,5 / 49.95
const PLAIN = /^\d+(?:[.,]\d{1,2})?$/

/**
 * A typed German euro amount, or null when it is empty, invalid or can be read in two ways.
 * Cents never have three digits, so "1.299" can only mean 1299; "1,299" is refused.
 */
export function parseEuroInput(input: string): number | null {
  const text = input.trim().replace(/^€\s*|\s*(?:€|EUR)$/gi, '')
  if (GROUPED.test(text)) return Number(text.replace(/[.\s]/g, '').replace(',', '.'))
  if (PLAIN.test(text)) return Number(text.replace(',', '.'))
  return null
}

export type OptionalEuroInput = { ok: true; value: number | null } | { ok: false; error: string }

/** An amount that may stay empty, which is null. */
export function readOptionalEuro(text: string): OptionalEuroInput {
  if (!text.trim()) return { ok: true, value: null }
  const value = parseEuroInput(text)
  return value === null ? { ok: false, error: EURO_INPUT_ERROR } : { ok: true, value }
}

export type ListingPriceInput =
  | { ok: true; price: number; discountPrice: number | null }
  /** `price` is the regular price when only the sale price is wrong. */
  | { ok: false; price: number | null; error: string }

/** The two price fields of a listing as typed: what gets sent, or the message to show. */
export function readListingPrices(priceText: string, discountText: string): ListingPriceInput {
  const price = priceText.trim() ? parseEuroInput(priceText) : 0
  if (price === null) return { ok: false, price: null, error: `Preis: ${EURO_INPUT_ERROR}` }
  if (price === 0) return { ok: false, price: null, error: 'Gib einen Preis über 0 € ein.' }

  const discount = readOptionalEuro(discountText)
  if (!discount.ok) return { ok: false, price, error: `Sale-Preis: ${discount.error}` }
  const discountPrice = discount.value
  if (discountPrice !== null && (discountPrice === 0 || discountPrice >= price)) {
    return { ok: false, price, error: 'Sale-Preis muss kleiner als der reguläre Preis sein (gleiche Basis).' }
  }
  return { ok: true, price, discountPrice }
}
