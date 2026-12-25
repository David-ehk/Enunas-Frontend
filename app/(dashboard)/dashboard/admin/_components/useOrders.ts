import { useCallback, useRef, useState } from 'react'
import { adminApi } from '@/lib/api'
import type { ApiOrder } from '@/types/api'

/**
 * The newest orders, for all tabs that show figures from them. `orders` is null when they could not be
 * loaded. While `loading` they may be older than what the admin just changed in another tab.
 */
export function useOrders() {
  const [orders, setOrders] = useState<ApiOrder[] | null>(null)
  const [loading, setLoading] = useState(true)
  const latestRequest = useRef(0)

  const reload = useCallback(async () => {
    const request = ++latestRequest.current
    setLoading(true)
    const loaded = await adminApi.orders.getAll().catch(() => null)
    if (request !== latestRequest.current) return
    setOrders(loaded)
    setLoading(false)
  }, [])

  return { orders, loading, reload }
}
