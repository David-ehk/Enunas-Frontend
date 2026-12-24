import type { ApiOrder } from '@/types/api'
import { isRevenueOrder, itemGross, toCents } from './brandRevenue'
import { berlinDate, lastMonths, type OverviewMonth } from './business'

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

/** The Berlin day of a backend timestamp, which is UTC even when it carries no zone. */
export function berlinDayOf(iso: string): string {
  return berlinDate(new Date(/Z$|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`))
}

/** The months to ask for: the year so far, and always the previous month for the comparison. */
export function monthsForYear(current: string): { from: string; to: string } {
  const january = `${current.slice(0, 4)}-01`
  const previous = lastMonths(current, 2).from
  return { from: previous < january ? previous : january, to: current }
}

/** The ledger's months of the current year added up. Starts again at 0 on 1 January, Berlin time. */
export function yearToDate(months: OverviewMonth[], current: string): { sales: number; commission: number } {
  const year = months.filter(m => m.month.slice(0, 4) === current.slice(0, 4))
  return {
    sales: toCents(year.reduce((sum, m) => sum + m.sales, 0)),
    commission: toCents(year.reduce((sum, m) => sum + m.commission, 0)),
  }
}
