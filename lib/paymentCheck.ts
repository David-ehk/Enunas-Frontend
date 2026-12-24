import { orderApi } from '@/lib/api'
import type { ApiOrder } from '@/types/api'

/**
 * Lets the backend ask Mollie about a pending order, at most once per page visit: `asked` holds the
 * orders already asked about and belongs to the page. Null when there is nothing new to show. That
 * includes a failed call, because the page still has the order it loaded.
 */
export async function checkPendingPayment(order: ApiOrder, asked: Set<string>): Promise<ApiOrder | null> {
  const id = String(order.id)
  if (order.status !== 'PENDING' || asked.has(id)) return null
  asked.add(id)
  try {
    return await orderApi.checkPayment(order.id)
  } catch {
    return null
  }
}
