'use client'

import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react'
import { publicBrandApi } from '@/lib/api/modules/publicBrandApi'
import type { Loadable } from '@/lib/loadable'
import { shippingEstimate, type BrandShipping, type ShippingEstimate } from '@/lib/pricing'

// Module-scope store shared by the product page, the cart and the checkout: one request per brand,
// and a retry on one of them updates all.
type Profiles = Readonly<Record<string, Loadable<BrandShipping>>>
/** Any product of the brand: the brand is looked up through it. */
interface BrandItem { brand: string; productId: string }
// A request that hangs must end, or the order would stay blocked without a way to try again.
const TIMEOUT_MS = 15_000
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
function load(items: BrandItem[]) {
  for (const { brand, productId } of items) {
    const kind = profiles[brand]?.kind
    if (kind === 'loading' || kind === 'loaded') continue
    setProfile(brand, { kind: 'loading' })
    const timeout = new Promise<null>(resolve => setTimeout(resolve, TIMEOUT_MS, null))
    Promise.race([publicBrandApi.getShippingOrNull(productId), timeout])
      .then(value => setProfile(brand, value ? { kind: 'loaded', value } : { kind: 'failed' }))
  }
}

const LOADING: Loadable<BrandShipping> = { kind: 'loading' }

/** The shipping profile per brand name. A failed one is loaded again by `retry` or the next mount. */
export function useBrandProfiles(items: BrandItem[]): { byBrand: Profiles; retry: () => void } {
  // Stable key so a new array with the same products does not refetch.
  const key = JSON.stringify(items.map(({ brand, productId }) => ({ brand, productId })))
  const all = useSyncExternalStore(subscribe, () => profiles, () => NONE)
  const wanted = useMemo((): BrandItem[] => JSON.parse(key), [key])

  const retry = useCallback(() => load(wanted), [wanted])
  useEffect(() => load(wanted), [wanted])

  const byBrand = useMemo(
    () => Object.fromEntries(wanted.map(({ brand }) => [brand, all[brand] ?? LOADING])),
    [wanted, all],
  )
  return { byBrand, retry }
}

/** Per-brand shipping lines and their total for a cart; the standard rate while a profile is not loaded. */
export function useShippingEstimate(items: (BrandItem & { price: number; quantity: number })[]): ShippingEstimate {
  const { byBrand } = useBrandProfiles(items)
  return useMemo(() => {
    const loaded = Object.entries(byBrand).flatMap(([brand, p]) => (p.kind === 'loaded' ? [[brand, p.value]] : []))
    return shippingEstimate(items, Object.fromEntries(loaded))
  }, [items, byBrand])
}
