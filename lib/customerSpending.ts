import type { AdminCustomer, ApiOrder } from '@/types/api'
import { backendTime } from './backendTime'
import { isRevenueOrder } from './brandRevenue'
import { berlinDate } from './business'
import { isSaleAmountExact, mayMissOrders, sumSales } from './platformRevenue'

export type CustomerSpending =
  | { kind: 'none' }
  | { kind: 'known'; total: number; count: number }
  | { kind: 'unknown'; count: number }

/** The paid orders per user id. */
export function paidOrdersByBuyer(orders: ApiOrder[]): Map<string, ApiOrder[]> {
  const byBuyer = new Map<string, ApiOrder[]>()
  for (const o of orders.filter(isRevenueOrder)) {
    const buyer = String(o.buyerId)
    byBuyer.set(buyer, [...(byBuyer.get(buyer) ?? []), o])
  }
  return byBuyer
}

/**
 * What a customer paid, refunds deducted. The backend's own `totalSpent` still contains refunds, so the
 * amount comes from the orders, and only when every paid order the backend counts is loaded and exact.
 */
export function customerSpending(customer: AdminCustomer, paidByBuyer: Map<string, ApiOrder[]>): CustomerSpending {
  const count = customer.totalOrders
  if (count === 0) return { kind: 'none' }
  const paid = paidByBuyer.get(String(customer.userId)) ?? []
  return paid.length === count && paid.every(isSaleAmountExact) ? { kind: 'known', total: sumSales(paid), count } : { kind: 'unknown', count }
}

const DAYS_30 = 30 * 86_400_000

/** Buyers of the 30 days before the last 30, and how many of them paid again since. Null when orders are missing. */
export function returningBuyers(orders: ApiOrder[], nowMs: number): { before: number; returned: number } | null {
  if (mayMissOrders(orders, berlinDate(new Date(nowMs - 2 * DAYS_30)))) return null
  const recent = new Set<string>()
  const before = new Set<string>()
  for (const o of orders.filter(isRevenueOrder)) {
    const age = nowMs - backendTime(o.createdAt).getTime()
    if (age < DAYS_30) recent.add(String(o.buyerId))
    else if (age < 2 * DAYS_30) before.add(String(o.buyerId))
  }
  return { before: before.size, returned: [...before].filter(id => recent.has(id)).length }
}
