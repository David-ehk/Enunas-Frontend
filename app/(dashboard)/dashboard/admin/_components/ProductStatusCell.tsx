import { useEffect, useState } from 'react'
import { adminApi } from '@/lib/api'
import { productStatusTab } from '@/lib/adminProductStatus'
import type { AdminApiProduct } from '@/types/api'
import { StatusBadge, TD } from './shared'

const BRAND_BLOCKED: Record<string, string> = {
  SUSPENDED: 'Marke gesperrt',
  REJECTED: 'Marke abgelehnt',
  PENDING_REVIEW: 'Marke noch nicht freigegeben',
}

/** The status per brand id, loaded with the page because a brand may have been blocked since. Empty when that fails. */
export function useBrandStatuses(): Map<string, string> {
  const [statuses, setStatuses] = useState<Map<string, string>>(new Map())
  useEffect(() => {
    adminApi.brands.getAll()
      .then(brands => setStatuses(new Map(brands.map(b => [String(b.id), b.status]))))
      .catch(() => {})
  }, [])
  return statuses
}

/** The product's own status. A product of a blocked brand stays out of the shop whatever its status says. */
export default function ProductStatusCell({ product, brandStatuses }: { product: AdminApiProduct; brandStatuses: Map<string, string> }) {
  const tab = productStatusTab(product.status)
  const blocked = tab === 'APPROVED' || tab === 'SUSPENDED'
    ? BRAND_BLOCKED[brandStatuses.get(String(product.brandId)) ?? '']
    : undefined
  return (
    <TD>
      <StatusBadge status={product.status} />
      {blocked && <p className="mt-1 max-w-[180px] text-[12px] leading-snug text-[#7A5C1E]">{`${blocked}, erst nach Freigabe der Marke sichtbar`}</p>}
    </TD>
  )
}
