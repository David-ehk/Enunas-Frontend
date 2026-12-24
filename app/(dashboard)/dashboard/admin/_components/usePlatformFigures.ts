import { useEffect, useMemo, useState } from 'react'
import { businessApi } from '@/lib/api/modules/businessApi'
import { berlinMonth, type OverviewMonth, type Totals } from '@/lib/business'
import { countedSales, ledgerRanges, mayMissOrders, monthsForYear, totalsByBrand, type BrandTotals } from '@/lib/platformRevenue'
import { ADMIN_ORDERS_PAGE } from '@/lib/api/modules/adminApi'
import type { ApiOrder } from '@/types/api'

export type Loadable<T> = { kind: 'loading' } | { kind: 'ready'; data: T } | { kind: 'failed' }

const NONE_EXCLUDED: ReadonlySet<string> = new Set()

function useRequest<T>(request: () => Promise<T>): Loadable<T> {
  const [state, setState] = useState<Loadable<T>>({ kind: 'loading' })
  // The requests are fixed for the life of the page, so each one runs once.
  const [run] = useState(() => request)
  useEffect(() => {
    let alive = true
    run()
      .then(data => { if (alive) setState({ kind: 'ready', data }) })
      .catch(() => { if (alive) setState({ kind: 'failed' }) })
    return () => { alive = false }
  }, [run])
  return state
}

/** Sales and commission as the ledger has them, the same source as "Geschäftszahlen". */
export function usePlatformFigures() {
  const { from, to } = monthsForYear(berlinMonth())
  const months: Loadable<OverviewMonth[]> = useRequest(() => businessApi.overview(from, to).then(o => o.months))
  const totals: Loadable<Totals> = useRequest(() => businessApi.totals())
  return { months, totals }
}

/** Sales and paid orders per brand id since the start, from the ledger like "Gesamtumsatz". */
export function useBrandTotals(): Loadable<Map<string, BrandTotals>> {
  return useRequest(async () => {
    const { start, through } = await businessApi.totals()
    const parts = await Promise.all(ledgerRanges(start, through).map(r => businessApi.overview(r.from, r.to)))
    return totalsByBrand(parts.flatMap(p => p.months))
  })
}

/**
 * The loaded orders that count as sales, null when they could not be loaded. `note` says what may be
 * wrong with the figures from `firstDay` on.
 */
export function useCountedSales(orders: ApiOrder[] | null, firstDay: string) {
  const excludedIds: Loadable<ReadonlySet<string>> = useRequest(() =>
    businessApi.listExcluded().then(rows => new Set(rows.map(r => String(r.orderId)))))
  const excluded = excludedIds.kind === 'ready' ? excludedIds.data : NONE_EXCLUDED
  const sales = useMemo(() => orders && countedSales(orders, excluded), [orders, excluded])
  const note = [
    excludedIds.kind === 'failed' && 'Ausgeschlossene Testbestellungen konnten nicht geladen werden und sind evtl. enthalten.',
    orders && mayMissOrders(orders, firstDay) && `Es wurden nur die neuesten ${ADMIN_ORDERS_PAGE} Bestellungen geladen, der Umsatz kann höher sein.`,
  ].filter(Boolean).join(' ')
  return { sales, note }
}
