'use client'

import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react'
import { publicBrandApi } from '@/lib/api/modules/publicBrandApi'
import type { Loadable } from '@/lib/loadable'
import { shippingEstimate, type BrandShipping, type ShippingEstimate } from '@/lib/pricing'
import { withTimeout } from '@/lib/withTimeout'

// Module-scope store shared by the product page, the cart and the checkout: one request per brand,
// and a retry on one of them updates all.
type Profiles = Readonly<Record<string, Loadable<BrandShipping>>>
/** A product of the brand: the brand is looked up through its products. */
interface BrandItem { brand: string; productId: string }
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

/** Asks through one product after the other: one that was taken offline no longer names its brand. */
async function shippingThroughAny(productIds: Iterable<string>): Promise<BrandShipping | null> {
  for (const productId of productIds) {
    const shipping = await publicBrandApi.getShippingOrNull(productId)
    if (shipping) return shipping
  }
  return null
}

/** Loads what is neither there nor on its way. */
function load(items: BrandItem[]) {
  for (const brand of new Set(items.map(item => item.brand))) {
    const kind = profiles[brand]?.kind
    if (kind === 'loading' || kind === 'loaded') continue
    setProfile(brand, { kind: 'loading' })
    const productIds = new Set(items.filter(item => item.brand === brand).map(item => item.productId))
    // A request that hangs must end, or the order would stay blocked without a way to try again.
    withTimeout(shippingThroughAny(productIds))
      .catch(() => null)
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
