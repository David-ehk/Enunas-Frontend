import { afterEach, describe, it, expect, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { useBrandProfiles } from './useBrandShipping'
import { publicBrandApi } from '@/lib/api/modules/publicBrandApi'

const shipping = { cost: 8, freeShippingThreshold: null }

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('useBrandProfiles', () => {
  it('leaves a failed fetch unknown and retries it on the next mount', async () => {
    const get = vi.spyOn(publicBrandApi, 'getShippingOrNull').mockResolvedValueOnce(null).mockResolvedValue(shipping)
    const items = [{ brand: 'Acme', productId: '1' }]

    const first = renderHook(() => useBrandProfiles(items))
    await waitFor(() => expect(first.result.current.byBrand.Acme).toEqual({ kind: 'failed' }))
    first.unmount()

    const second = renderHook(() => useBrandProfiles(items))
    await waitFor(() => expect(second.result.current.byBrand.Acme).toEqual({ kind: 'loaded', value: shipping }))
    expect(get).toHaveBeenCalledTimes(2)
  })

  it('gives up on a request that never answers, so it can be tried again', async () => {
    vi.useFakeTimers()
    const get = vi.spyOn(publicBrandApi, 'getShippingOrNull').mockReturnValueOnce(new Promise(() => {})).mockResolvedValue(shipping)
    const { result } = renderHook(() => useBrandProfiles([{ brand: 'Slow', productId: '2' }]))
    expect(result.current.byBrand.Slow).toEqual({ kind: 'loading' })

    await act(() => vi.advanceTimersByTimeAsync(30_000))
    expect(result.current.byBrand.Slow).toEqual({ kind: 'failed' })

    await act(async () => result.current.retry())
    expect(result.current.byBrand.Slow).toEqual({ kind: 'loaded', value: shipping })
    expect(get).toHaveBeenCalledTimes(2)
  })
})
