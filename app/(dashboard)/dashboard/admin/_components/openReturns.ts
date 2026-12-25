import type { ApiOrder } from '@/types/api'
import { ordersPageFull } from '@/lib/platformRevenue'

/**
 * How many loaded orders wait for an answer to a return request, null when it is not known. Only the
 * newest orders are loaded, and a return can come weeks later: with a full page there may be more.
 */
export function openReturns(orders: ApiOrder[] | null): number | string | null {
  if (!orders) return null
  const open = orders.filter(o => o.status === 'RETURN_REQUESTED').length
  if (!ordersPageFull(orders)) return open
  return open > 0 ? `mind. ${open}` : null
}
