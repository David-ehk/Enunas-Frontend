import { useCallback, useRef, useState } from 'react'
import { adminApi } from '@/lib/api'
import type { ApiOrder } from '@/types/api'

/**
 * The newest orders, for all tabs that show figures from them. `orders` is null when they could not be
 * loaded. While `loading` they may be older than what the admin just changed in another tab.
 */
export function useOrders() {
  const [orders, setOrders] = useState<ApiOrder[] | null>(null)
  // How many of all orders have an open return request, null when it could not be loaded.
  const [returnRequests, setReturnRequests] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const latestRequest = useRef(0)

  const reload = useCallback(async () => {
    const request = ++latestRequest.current
    setLoading(true)
    const [loaded, requests] = await Promise.all([
      adminApi.orders.getAll().catch(() => null),
      adminApi.orders.countByStatus('RETURN_REQUESTED').catch(() => null),
    ])
    if (request !== latestRequest.current) return
    setOrders(loaded)
    setReturnRequests(requests)
    setLoading(false)
  }, [])

  return { orders, returnRequests, loading, reload }
}
