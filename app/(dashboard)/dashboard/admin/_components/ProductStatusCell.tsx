import { useEffect, useState } from 'react'
import { adminApi } from '@/lib/api'
import { productStatusTab } from '@/lib/adminProductStatus'
import { BRAND_BLOCKED_LABEL } from '@/lib/brandStatus'
import type { AdminApiProduct, BrandStatus } from '@/types/api'
import { StatusBadge, TD } from './shared'

/** The status per brand id, loaded with the page because a brand may have been blocked since. Empty when that fails. */
export function useBrandStatuses(): Map<string, BrandStatus> {
  const [statuses, setStatuses] = useState<Map<string, BrandStatus>>(new Map())
  useEffect(() => {
    adminApi.brands.getAll()
      .then(brands => setStatuses(new Map(brands.map(b => [String(b.id), b.status]))))
      .catch(() => {})
  }, [])
  return statuses
}

/** The product's own status. A product of a blocked brand stays out of the shop whatever its status says. */
export default function ProductStatusCell({ product, brandStatuses }: { product: AdminApiProduct; brandStatuses: Map<string, BrandStatus> }) {
  const tab = productStatusTab(product.status)
  const brandStatus = brandStatuses.get(String(product.brandId))
  const blocked = brandStatus && (tab === 'APPROVED' || tab === 'SUSPENDED') && BRAND_BLOCKED_LABEL[brandStatus]
  return (
    <TD>
      <StatusBadge status={product.status} />
      {blocked && (
        <div className="mt-1 max-w-[180px] text-[12px] leading-snug text-[#7A5C1E]">
          <p>{`${blocked}, erst nach Freigabe der Marke sichtbar`}</p>
          {tab === 'SUSPENDED' && <p>Danach auch das Produkt reaktivieren.</p>}
        </div>
      )}
    </TD>
  )
}
