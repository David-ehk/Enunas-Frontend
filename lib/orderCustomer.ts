import type { AdminCustomer, ApiOrder } from '@/types/api'

/** Who placed the order: the customer's name, or the e-mail of the order when the customer is not loaded. */
export function orderCustomerLabel(order: ApiOrder, customers: AdminCustomer[]): string {
  // `buyerId` is the user's id, not the customer's.
  const customer = customers.find(c => String(c.userId) === String(order.buyerId))
  const name = [customer?.firstName, customer?.lastName].filter(Boolean).join(' ')
  return name || customer?.email || order.buyerEmail || '—'
}
