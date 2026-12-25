import type { ApiOrder } from '@/types/api'
import { ordersPageFull } from '@/lib/platformRevenue'

/**
 * How many orders wait for an answer to a return request, null when it is not known. `total` is the
 * backend's number. Without it only the newest orders are counted, and a return can come weeks later:
 * with a full page there may be more.
 */
export function openReturns(orders: ApiOrder[] | null, total: number | null): number | string | null {
  if (total !== null) return total
  if (!orders) return null
  const open = orders.filter(o => o.status === 'RETURN_REQUESTED').length
  if (!ordersPageFull(orders)) return open
  return open > 0 ? `mind. ${open}` : null
}
