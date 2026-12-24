import { fetcher, FetchError } from '../fetcher'
import { generateSlug } from '@/lib/product'
import { DEFAULT_BRAND_SHIPPING, type BrandShipping } from '@/lib/pricing'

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

/** The slug rule of the backend for brands, which turns an umlaut or "&" into a hyphen. */
const storedSlug = (brandName: string): string =>
  brandName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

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

  /** The brand's shipping block, or null when it cannot be determined (error, 404, old backend). */
  async getShippingOrNull(brandName: string): Promise<BrandShipping | null> {
    try {
      for (const slug of new Set([generateSlug(brandName), storedSlug(brandName)])) {
        const brand = await publicBrandApi.getBySlug(slug)
        // The first spelling can belong to another brand: "Mueller" when asked for "Müller".
        const isOther = brand && brand.brandName !== brandName && storedSlug(brand.brandName ?? '') === slug
        if (brand && !isOther) return brand.shipping ?? null
      }
      return null
    } catch {
      return null
    }
  },

  /** The brand's shipping rate and free-shipping threshold; the standard rate when unknown. */
  async getShipping(brandName: string): Promise<BrandShipping> {
    return (await publicBrandApi.getShippingOrNull(brandName)) ?? DEFAULT_BRAND_SHIPPING
  },
}
