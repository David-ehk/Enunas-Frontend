import type { ApiOrder } from '@/types/api'
import { isRevenueOrder, itemGross, toCents } from './brandRevenue'

/**
 * What is left of a paid order's total (incl. VAT and shipping) after refunded returns and cancelled items.
 * Only for the day figures; months and totals come from the ledger (businessApi).
 */
export function saleAmount(order: ApiOrder): number {
  const refundedReturns = (order.returns ?? []).filter(r => r.status === 'REFUNDED')
  // An older refund without a return row: nothing says how much, but the order was paid back.
  if (order.status === 'REFUNDED' && refundedReturns.length === 0) return 0
  const refunded = refundedReturns.reduce((sum, r) => sum + (r.refundAmount ?? 0), 0)
  const cancelled = (order.items ?? [])
    .filter(i => i.cancellationState === 'CANCELLED')
    .reduce((sum, i) => sum + itemGross(i), 0)
  return Math.max(0, toCents((order.total ?? order.totalAmount ?? 0) - refunded - cancelled))
}

/** Orders that count as sales: really paid, not cancelled, not excluded as a test order. */
export function countedSales(orders: ApiOrder[], excludedIds: ReadonlySet<string>): ApiOrder[] {
  return orders.filter(o => isRevenueOrder(o) && !excludedIds.has(String(o.id)))
}

export const sumSales = (orders: ApiOrder[]) => toCents(orders.reduce((sum, o) => sum + saleAmount(o), 0))
