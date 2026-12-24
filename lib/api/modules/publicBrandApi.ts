import { fetcher, FetchError } from '../fetcher'
import type { RawProductResponse } from '../productResponseAdapter'
import type { BrandShipping } from '@/lib/pricing'

// Mirrors backend BrandPublicProfileDto — GET /brands/slug/{slug}/public-profile (no auth),
// the slug twin of /brands/{id}/public-profile. ACTIVE brands only; no email/address/VAT data.
// logoUrl/heroImageUrl are null when the brand hasn't uploaded one.
export interface PublicBrand {
  id: number
  brandName: string
  slug: string
  logoUrl: string | null
  heroImageUrl: string | null
  description: string | null
  country: string | null
  websiteUrl: string | null
  instagramHandle: string | null
  tiktokHandle: string | null
  shipping?: BrandShipping
}

export const publicBrandApi = {
  /** null when no ACTIVE brand has that slug (404). Other failures are rethrown. */
  async getBySlug(slug: string): Promise<PublicBrand | null> {
    try {
      return await fetcher<PublicBrand>(`/brands/slug/${encodeURIComponent(slug)}/public-profile`, { auth: false })
    } catch (err) {
      if (err instanceof FetchError && err.status === 404) return null
      throw err
    }
  },

  /**
   * The shipping block of the brand that sells this product, or null when it cannot be determined
   * (error, 404, old backend). Goes through the product because it names the brand's id; a cart
   * only holds the brand's name.
   */
  async getShippingOrNull(productId: string): Promise<BrandShipping | null> {
    try {
      const { brandId } = await fetcher<Pick<RawProductResponse, 'brandId'>>(
        `/products/${encodeURIComponent(productId)}`, { auth: false },
      )
      if (brandId == null) return null
      const brand = await fetcher<PublicBrand>(`/brands/${brandId}/public-profile`, { auth: false })
      return brand.shipping ?? null
    } catch {
      return null
    }
  },
}
