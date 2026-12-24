'use client'

import { useCallback, useEffect, useState } from 'react'
import { productApi } from '@/lib/api'
import type { Loadable } from '@/lib/loadable'

/** Material per product id; null when the brand gave none. A missing entry is still loading. */
export function useProductMaterials(productIds: string[]): {
  byProduct: Record<string, Loadable<string | null> | undefined>
  retry: (productId: string) => void
} {
  // Stable key so a new array with the same products does not refetch.
  const key = [...new Set(productIds)].sort().join(',')
  const [byProduct, setByProduct] = useState<Record<string, Loadable<string | null>>>({})

  const load = useCallback((id: string) => {
    const set = (material: Loadable<string | null>) => setByProduct(prev => ({ ...prev, [id]: material }))
    productApi.getById(id)
      .then(product => set({ kind: 'loaded', value: product.details?.material?.trim() || null }))
      .catch(() => set({ kind: 'failed' }))
  }, [])

  useEffect(() => {
    for (const id of key === '' ? [] : key.split(',')) load(id)
  }, [key, load])

  const retry = useCallback((id: string) => {
    setByProduct(prev => ({ ...prev, [id]: { kind: 'loading' } }))
    load(id)
  }, [load])

  return { byProduct, retry }
}
