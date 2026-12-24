import { afterEach, expect, it, vi } from 'vitest'
import { publicBrandApi, type PublicBrand } from './publicBrandApi'

// The backend stores "Müller & Söhne" as "m-ller-s-hne" (BrandPartnerService.slugify), while the
// storefront writes "mueller-soehne". A brand that is not found cannot be ordered from.
const brand = (brandName: string, deliveryDays: number) =>
  ({ brandName, shipping: { cost: 5, freeShippingThreshold: null, deliveryDays } }) as PublicBrand

function stored(brands: Record<string, PublicBrand>) {
  return vi.spyOn(publicBrandApi, 'getBySlug').mockImplementation(async slug => brands[slug] ?? null)
}

afterEach(() => vi.restoreAllMocks())

it.each([
  ['Müller & Söhne', 'm-ller-s-hne'],
  ['H&M', 'h-m'],
])('finds %s under the slug the backend stored', async (name, slug) => {
  stored({ [slug]: brand(name, 40) })
  expect((await publicBrandApi.getShippingOrNull(name))?.deliveryDays).toBe(40)
})

it('never answers with the delivery time of another brand', async () => {
  stored({ 'mueller': brand('Mueller', 3), 'm-ller': brand('Müller', 40) })
  expect((await publicBrandApi.getShippingOrNull('Müller'))?.deliveryDays).toBe(40)
})
