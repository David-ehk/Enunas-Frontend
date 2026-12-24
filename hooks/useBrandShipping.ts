'use client'

import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react'
import { publicBrandApi } from '@/lib/api/modules/publicBrandApi'
import type { Loadable } from '@/lib/loadable'
import { shippingEstimate, type BrandShipping, type ShippingEstimate } from '@/lib/pricing'

// Module-scope store shared by the product page, the cart and the checkout: one request per brand,
// and a retry on one of them updates all.
type Profiles = Readonly<Record<string, Loadable<BrandShipping>>>
const NONE: Profiles = {}
let profiles: Profiles = NONE
const listeners = new Set<() => void>()

function setProfile(brand: string, profile: Loadable<BrandShipping>) {
  profiles = { ...profiles, [brand]: profile }
  listeners.forEach(listener => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** Loads what is neither there nor on its way. */
function load(brands: string[]) {
  for (const brand of brands) {
    const kind = profiles[brand]?.kind
    if (kind === 'loading' || kind === 'loaded') continue
    setProfile(brand, { kind: 'loading' })
    publicBrandApi.getShippingOrNull(brand)
      .then(value => setProfile(brand, value ? { kind: 'loaded', value } : { kind: 'failed' }))
  }
}

const LOADING: Loadable<BrandShipping> = { kind: 'loading' }

/** The shipping profile per brand name. A failed one is loaded again by `retry` or the next mount. */
export function useBrandProfiles(brands: string[]): { byBrand: Profiles; retry: () => void } {
  // Stable key so a new array with the same brands does not refetch.
  const key = [...new Set(brands)].sort().join('\u0000')
  const all = useSyncExternalStore(subscribe, () => profiles, () => NONE)
  const names = useMemo(() => (key === '' ? [] : key.split('\u0000')), [key])

  const retry = useCallback(() => load(names), [names])
  useEffect(() => load(names), [names])

  const byBrand = useMemo(
    () => Object.fromEntries(names.map(name => [name, all[name] ?? LOADING])),
    [names, all],
  )
  return { byBrand, retry }
}

/** Shipping rate and free-shipping threshold per brand name; undefined while loading or if the fetch failed. */
export function useBrandShipping(brands: string[]): Record<string, BrandShipping | undefined> {
  const { byBrand } = useBrandProfiles(brands)
  return useMemo(
    () => Object.fromEntries(
      Object.entries(byBrand).map(([brand, p]) => [brand, p.kind === 'loaded' ? p.value : undefined]),
    ),
    [byBrand],
  )
}

/** Per-brand shipping lines and their total for a cart, using each brand's loaded profile. */
export function useShippingEstimate(items: { brand: string; price: number; quantity: number }[]): ShippingEstimate {
  const profiles = useBrandShipping(items.map(i => i.brand))
  return useMemo(() => shippingEstimate(items, profiles), [items, profiles])
}
