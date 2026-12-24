'use client'

import { useEffect, useState } from 'react'
import { productApi } from '@/lib/api'

/** Material per product id. A product that cannot be loaded, or has none, is missing from the map. */
export function useProductMaterials(productIds: string[]): Record<string, string | undefined> {
  // Stable key so a new array with the same products does not refetch.
  const key = [...new Set(productIds)].sort().join(',')
  const [materials, setMaterials] = useState<Record<string, string>>({})

  useEffect(() => {
    let alive = true
    for (const id of key === '' ? [] : key.split(',')) {
      productApi.getById(id)
        .then(product => {
          const material = product.details?.material?.trim()
          if (alive && material) setMaterials(prev => ({ ...prev, [id]: material }))
        })
        // The order stays possible: the material is on the product page too.
        .catch(() => {})
    }
    return () => { alive = false }
  }, [key])

  return materials
}
