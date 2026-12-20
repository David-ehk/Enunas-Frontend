/**
 * The size of a product that was created in exactly one size, else null. Stock plays no part: a
 * second size that is sold out still leaves the customer to choose.
 */
export function onlySize(variants: { size: string }[]): string | null {
  const sizes = new Set(variants.map(v => v.size))
  return sizes.size === 1 ? variants[0].size : null
}
