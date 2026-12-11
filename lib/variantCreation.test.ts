import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createVariantWithListing } from './variantCreation'
import { brandApi } from '@/lib/api/modules/brandApi'

vi.mock('@/lib/api/modules/brandApi', () => ({
  brandApi: { variants: { create: vi.fn() }, listings: { create: vi.fn() } },
}))

describe('createVariantWithListing', () => {
  const dto = { color: 'BLACK', size: 'M', stockQuantity: 2, weightGrams: 250 }
  const tpl = { price: 50, priceInputMode: 'GROSS' as const }
  beforeEach(() => { vi.clearAllMocks() })

  it('sends the new variantId on the listing', async () => {
    vi.mocked(brandApi.variants.create).mockResolvedValue({ id: '77' } as never)
    vi.mocked(brandApi.listings.create).mockResolvedValue({} as never)
    const r = await createVariantWithListing('p1', dto, tpl)
    expect(brandApi.listings.create).toHaveBeenCalledWith('p1', { price: 50, priceInputMode: 'GROSS', variantId: 77 })
    expect(r.listingFailed).toBe(false)
  })
  it('keeps the variant and flags failure when the listing rejects', async () => {
    vi.mocked(brandApi.variants.create).mockResolvedValue({ id: '77' } as never)
    vi.mocked(brandApi.listings.create).mockRejectedValue(new Error('x'))
    const r = await createVariantWithListing('p1', dto, tpl)
    expect(r.variant.id).toBe('77')
    expect(r.listingFailed).toBe(true)
  })
})
