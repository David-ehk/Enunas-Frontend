import { useCallback, useRef, useState } from 'react'
import { paymentAlertsApi } from '@/lib/api/modules/paymentAlertsApi'
import type { PaymentAlert } from '@/lib/api/modules/paymentAlertsApi'

/**
 * The open payment alerts, null until they could be loaded once. When loading them again fails, the old
 * list stays, so that a note being typed is not lost, and `outdated` is true.
 */
export function usePaymentAlerts() {
  const [alerts, setAlerts] = useState<PaymentAlert[] | null>(null)
  const [outdated, setOutdated] = useState(false)
  const latestRequest = useRef(0)

  const reload = useCallback(async () => {
    const request = ++latestRequest.current
    const loaded = await paymentAlertsApi.list().catch(() => null)
    if (request !== latestRequest.current) return
    if (loaded) setAlerts(loaded)
    setOutdated(!loaded)
  }, [])

  /** Takes a closed alert off the list. The new request makes a running one, which may still hold it, count as old. */
  const remove = useCallback((id: number) => {
    setAlerts(prev => prev && prev.filter(a => a.id !== id))
    reload()
  }, [reload])

  return { alerts, outdated, reload, remove }
}
