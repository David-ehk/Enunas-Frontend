import { describe, it, expect, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { useBrandShipping } from './useBrandShipping'
import { publicBrandApi, type PublicBrand } from '@/lib/api/modules/publicBrandApi'

describe('useBrandShipping', () => {
  it('leaves a failed fetch unknown and retries it on the next mount', async () => {
    const get = vi.spyOn(publicBrandApi, 'getBySlug')
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue({ shipping: { cost: 8, freeShippingThreshold: null } } as PublicBrand)

    const first = renderHook(() => useBrandShipping(['Acme']))
    await waitFor(() => expect(get).toHaveBeenCalledTimes(1))
    await new Promise(r => setTimeout(r, 0))
    expect(first.result.current.Acme).toBeUndefined()
    first.unmount()

    const second = renderHook(() => useBrandShipping(['Acme']))
    await waitFor(() => expect(second.result.current.Acme).toEqual({ cost: 8, freeShippingThreshold: null }))
  })
})
