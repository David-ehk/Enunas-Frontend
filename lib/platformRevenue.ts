import type { ApiOrder, ReturnSummary } from '@/types/api'
import { backendTime } from './backendTime'
import { isRevenueOrder, itemGross, toCents } from './brandRevenue'
import { ADMIN_ORDERS_PAGE } from './api/modules/adminApi'
import { berlinDate, lastMonths, type BrandMonth, type OverviewMonth, type Totals } from './business'

/**
 * What is left of a paid order's total (incl. VAT and shipping) after refunded returns and cancelled items.
 * Only for the day figures; months and totals come from the ledger (businessApi).
 */
export function saleAmount(order: ApiOrder): number {
  const refundedReturns = (order.returns ?? []).filter(r => r.status === 'REFUNDED')
  // An older refund without a return row: nothing says how much, but the order was paid back.
  if (order.status === 'REFUNDED' && refundedReturns.length === 0) return 0
  const refunded = refundedReturns.reduce((sum, r) => sum + (r.refundAmount ?? 0), 0)
  // lineTotal is the price before the code, but only what was paid is refunded. The share is exact when the
  // code covers the whole order. An order with several brands does not say which items a brand's code covers.
  const paidShare = order.subtotal ? 1 - (order.discountAmount ?? 0) / order.subtotal : 1
  const cancelled = (order.items ?? [])
    .filter(i => i.cancellationState === 'CANCELLED')
    .reduce((sum, i) => sum + toCents(itemGross(i) * paidShare), 0)
  return Math.max(0, toCents((order.total ?? order.totalAmount ?? 0) - refunded - cancelled))
}

/** The backend sets the amount before it asks Mollie, and takes it back when Mollie refuses. */
function isRefundUnclear(ret: ReturnSummary): boolean {
  if (ret.status === 'REFUNDED') return ret.refundAmount == null
  return ret.refundAmount != null && ret.refundState !== 'FAILED'
}

/** False when the order does not tell how much was paid back, so that `saleAmount` may be wrong. */
export function isSaleAmountExact(order: ApiOrder): boolean {
  // A cancel paid everything back, but the backend did not cancel the order, for example because it shipped meanwhile.
  // Returns and single cancelled items keep their refund id to themselves.
  if (order.refundTransactionId && order.status !== 'CANCELLED' && order.status !== 'REFUNDED') return false
  const items = order.items ?? []
  if (items.some(i => i.cancellationState === 'PENDING') || (order.returns ?? []).some(isRefundUnclear)) return false
  if (!items.some(i => i.cancellationState === 'CANCELLED')) return true
  // A brand's last item takes its shipping along, but items carry no brand. Discounts are not given per item.
  return order.shippingSnapshots?.length === 1 && !order.discountAmount
}

/** Orders that count as sales: really paid, not cancelled, not excluded as a test order. */
export function countedSales(orders: ApiOrder[], excludedIds: ReadonlySet<string>): ApiOrder[] {
  return orders.filter(o => isRevenueOrder(o) && !excludedIds.has(String(o.id)))
}

export const sumSales = (orders: ApiOrder[]) => toCents(orders.reduce((sum, o) => sum + saleAmount(o), 0))

/** The Berlin day of a backend timestamp. */
export function berlinDayOf(iso: string): string {
  return berlinDate(backendTime(iso))
}

/** The last `n` days in Berlin, today included. Counts calendar days: with the clock change one lasts 23 or 25 hours. */
export function lastBerlinDays(n: number, now: Date = new Date()): string[] {
  const today = Date.parse(berlinDate(now))
  return Array.from({ length: n }, (_, i) => new Date(today - (n - 1 - i) * 86_400_000).toISOString().slice(0, 10))
}

/** The newest orders come as one page. When it is full, there may be older ones. */
export const ordersPageFull = (orders: ApiOrder[]) => orders.length >= ADMIN_ORDERS_PAGE

/** True when the page of orders is full and still ends on or after `firstDay`. */
export function mayMissOrders(orders: ApiOrder[], firstDay: string): boolean {
  const oldest = orders.at(-1)
  return oldest !== undefined && ordersPageFull(orders) && berlinDayOf(oldest.createdAt) >= firstDay
}

/** The months to ask for: the year so far, and always the previous month for the comparison. */
export function monthsForYear(current: string): { from: string; to: string } {
  const january = `${current.slice(0, 4)}-01`
  const previous = lastMonths(current, 2).from
  return { from: previous < january ? previous : january, to: current }
}

/** The most months GET /admin/business/overview answers at once. */
const LEDGER_MONTHS = 24

/** All months of the ledger as requests the backend answers, newest first. Empty when there is no data yet. */
export function ledgerRanges(start: Totals['start'], through: string): { from: string; to: string }[] {
  const ranges: { from: string; to: string }[] = []
  let to = through
  while (start !== null && start <= to) {
    const { from } = lastMonths(to, LEDGER_MONTHS)
    ranges.push({ from: from < start ? start : from, to })
    to = lastMonths(from, 2).from
  }
  return ranges
}

export type BrandTotals = Pick<BrandMonth, 'sales' | 'orders'>

const NO_SALES: BrandTotals = { sales: 0, orders: 0 }

/** Sales and paid orders per brand id over the given months. A brand without sales is missing. */
export function totalsByBrand(months: OverviewMonth[]): Map<string, BrandTotals> {
  const totals = new Map<string, BrandTotals>()
  for (const b of months.flatMap(m => m.brands)) {
    const id = String(b.brandId)
    const sum = totals.get(id) ?? NO_SALES
    totals.set(id, { sales: toCents(sum.sales + b.sales), orders: sum.orders + b.orders })
  }
  return totals
}

/** The figures of one brand, 0 when it has no sales. */
export function totalsOfBrand(totals: Map<string, BrandTotals>, brandId: string | number): BrandTotals {
  return totals.get(String(brandId)) ?? NO_SALES
}

/** The ledger's months of the current year added up. Starts again at 0 on 1 January, Berlin time. */
export function yearToDate(months: OverviewMonth[], current: string): { sales: number; commission: number } {
  const year = months.filter(m => m.month.slice(0, 4) === current.slice(0, 4))
  return {
    sales: toCents(year.reduce((sum, m) => sum + m.sales, 0)),
    commission: toCents(year.reduce((sum, m) => sum + m.commission, 0)),
  }
}
