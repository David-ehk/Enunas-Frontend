import type { ApiOrder } from '@/types/api'
import { returnableLines } from '@/lib/api/modules/returnsApi'

/**
 * Sorting, filtering and paging of the customer's "Meine Bestellungen" list. Done in the browser:
 * GET /orders/me ignores `sort`, and a customer's order history is small enough to load at once.
 */

export const ORDERS_PER_PAGE = 10

export type OrderSortId = 'neueste' | 'aelteste' | 'hoechster' | 'niedrigster'
export type OrderFilterId = 'alle' | 'unterwegs' | 'rueckgabe' | 'retouren' | 'storniert'

const time = (o: ApiOrder) => new Date(o.createdAt).getTime() || 0
const amount = (o: ApiOrder) => o.total ?? o.totalAmount ?? 0
const newestFirst = (a: ApiOrder, b: ApiOrder) => time(b) - time(a)

export const ORDER_SORTS: { id: OrderSortId; label: string; compare: (a: ApiOrder, b: ApiOrder) => number }[] = [
  { id: 'neueste',     label: 'Neueste zuerst',    compare: newestFirst },
  { id: 'aelteste',    label: 'Älteste zuerst',    compare: (a, b) => time(a) - time(b) },
  { id: 'hoechster',   label: 'Höchster Betrag',   compare: (a, b) => amount(b) - amount(a) || newestFirst(a, b) },
  { id: 'niedrigster', label: 'Niedrigster Betrag', compare: (a, b) => amount(a) - amount(b) || newestFirst(a, b) },
]

const IN_TRANSIT = ['PENDING', 'PAID', 'AWAITING_ADMIN', 'MANUAL_REVIEW', 'PARTIALLY_SHIPPED', 'SHIPPED', 'SHIPPING_PROBLEM']

export const ORDER_FILTERS: { id: OrderFilterId; label: string; matches: (o: ApiOrder) => boolean }[] = [
  { id: 'alle',      label: 'Alle',             matches: () => true },
  { id: 'unterwegs', label: 'Unterwegs',        matches: (o) => IN_TRANSIT.includes(String(o.status)) },
  { id: 'rueckgabe', label: 'Rückgabe möglich', matches: (o) => returnableLines(o).length > 0 },
  {
    id: 'retouren', label: 'Retouren',
    matches: (o) => (o.returns?.length ?? 0) > 0 || String(o.status).startsWith('RETURN_') || o.status === 'REFUNDED',
  },
  { id: 'storniert', label: 'Storniert',        matches: (o) => o.status === 'CANCELLED' },
]

export function applyOrderView(orders: ApiOrder[], filter: OrderFilterId, sort: OrderSortId): ApiOrder[] {
  const matches = ORDER_FILTERS.find((f) => f.id === filter)?.matches ?? (() => true)
  const compare = ORDER_SORTS.find((s) => s.id === sort)?.compare ?? newestFirst
  return orders.filter(matches).sort(compare)
}

export function orderFilterCounts(orders: ApiOrder[]): Record<OrderFilterId, number> {
  return Object.fromEntries(
    ORDER_FILTERS.map((f) => [f.id, orders.filter(f.matches).length]),
  ) as Record<OrderFilterId, number>
}

export function pageOf<T>(items: T[], page: number): { items: T[]; totalPages: number; page: number } {
  const totalPages = Math.max(1, Math.ceil(items.length / ORDERS_PER_PAGE))
  const p = page >= 0 && page < totalPages ? page : 0
  return { items: items.slice(p * ORDERS_PER_PAGE, (p + 1) * ORDERS_PER_PAGE), totalPages, page: p }
}
