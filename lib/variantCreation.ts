import { brandApi } from '@/lib/api/modules/brandApi'
import type { AdminApiVariant, ApiListing } from '@/types/api'
import { listingTemplateFor, newVariantWeight } from '@/lib/listingTemplate'
import type { ListingTemplate } from '@/lib/listingTemplate'

/**
 * Creates a variant and, when a price template exists, its listing so the size is sellable.
 * The variant is kept if the listing fails: `listingFailed` is then true.
 */
export async function createVariantWithListing(
  productId: string,
  dto: { color: string; size: string; stockQuantity: number; weightGrams: number },
  template: ListingTemplate | null,
): Promise<{ variant: AdminApiVariant; listingFailed: boolean }> {
  const variant = await brandApi.variants.create(productId, { ...dto, colorFamily: dto.color })
  if (!template) return { variant, listingFailed: true }
  try {
    await brandApi.listings.create(productId, { ...template, variantId: Number(variant.id) })
    return { variant, listingFailed: false }
  } catch {
    return { variant, listingFailed: true }
  }
}

export interface AddVariantsResult {
  created: AdminApiVariant[]
  /** Sizes whose variant exists but has no listing yet. */
  withoutListing: string[]
  createFailed: boolean
}

/**
 * Adds sizes of one colour in sequence (not in parallel: each new variant becomes a template
 * source for the next). Stops at the first failed create; already created sizes are returned.
 * `weightGrams` defaults to a same-colour sibling's weight.
 */
export async function addVariants(
  productId: string,
  existing: AdminApiVariant[],
  color: string,
  specs: { size: string; stockQuantity: number; weightGrams?: number }[],
): Promise<AddVariantsResult> {
  const listings = await brandApi.listings.list(productId).catch(() => [] as ApiListing[])
  let known = existing
  const result: AddVariantsResult = { created: [], withoutListing: [], createFailed: false }
  for (const spec of specs) {
    try {
      const { variant, listingFailed } = await createVariantWithListing(
        productId,
        { color, size: spec.size, stockQuantity: spec.stockQuantity, weightGrams: spec.weightGrams ?? newVariantWeight(color, known) },
        listingTemplateFor({ color }, known, listings),
      )
      known = [...known, variant]
      result.created.push(variant)
      if (listingFailed) result.withoutListing.push(spec.size)
    } catch {
      result.createFailed = true
      break
    }
  }
  return result
}
