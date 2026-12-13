'use client'

import { useEffect, useMemo, useState } from 'react'
import { publicBrandApi } from '@/lib/api/modules/publicBrandApi'
import { shippingEstimate, type BrandShipping, type ShippingEstimate } from '@/lib/pricing'

// Module-scope cache shared by the cart sidebar, cart summary and checkout: one request per brand.
// Only successful loads are cached; a failed fetch is retried the next time the hook mounts.
const cache = new Map<string, BrandShipping>()
const pending = new Map<string, Promise<BrandShipping | null>>()

function load(brand: string): Promise<BrandShipping | null> {
  let p = pending.get(brand)
  if (!p) {
    p = publicBrandApi.getShippingOrNull(brand)
      .then(s => { if (s) cache.set(brand, s); return s })
      .finally(() => pending.delete(brand))
    pending.set(brand, p)
  }
  return p
}

/** Shipping rate and free-shipping threshold per brand name; undefined while loading or if the fetch failed. */
export function useBrandShipping(brands: string[]): Record<string, BrandShipping | undefined> {
  // Stable key so a new array with the same brands does not refetch.
  const key = [...new Set(brands)].sort().join('\u0000')
  const [loaded, setLoaded] = useState<Record<string, BrandShipping>>({})

  useEffect(() => {
    let alive = true
    const missing = key === '' ? [] : key.split('\u0000').filter(b => !cache.has(b))
    for (const b of missing) {
      // null = unknown: stays undefined (estimates use the standard rate), retried on the next mount.
      load(b).then(s => { if (alive && s) setLoaded(prev => ({ ...prev, [b]: s })) })
    }
    return () => { alive = false }
  }, [key])

  return useMemo(
    () => Object.fromEntries((key === '' ? [] : key.split('\u0000')).map(b => [b, cache.get(b) ?? loaded[b]])),
    [key, loaded],
  )
}

/** Per-brand shipping lines and their total for a cart, using each brand's loaded profile. */
export function useShippingEstimate(items: { brand: string; price: number; quantity: number }[]): ShippingEstimate {
  const profiles = useBrandShipping(items.map(i => i.brand))
  return useMemo(() => shippingEstimate(items, profiles), [items, profiles])
}
