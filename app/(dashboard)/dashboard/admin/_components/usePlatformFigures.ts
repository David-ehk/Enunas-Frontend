import { useEffect, useMemo, useState } from 'react'
import { businessApi } from '@/lib/api/modules/businessApi'
import { berlinMonth, type OverviewMonth, type Totals } from '@/lib/business'
import { countedSales, monthsForYear } from '@/lib/platformRevenue'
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

/** The loaded orders that count as sales. `note` says so when test orders could not be told apart. */
export function useCountedSales(orders: ApiOrder[]) {
  const excludedIds: Loadable<ReadonlySet<string>> = useRequest(() =>
    businessApi.listExcluded().then(rows => new Set(rows.map(r => String(r.orderId)))))
  const excluded = excludedIds.kind === 'ready' ? excludedIds.data : NONE_EXCLUDED
  const sales = useMemo(() => countedSales(orders, excluded), [orders, excluded])
  const note = excludedIds.kind === 'failed'
    ? 'Ausgeschlossene Testbestellungen konnten nicht geladen werden und sind evtl. enthalten.'
    : undefined
  return { sales, note }
}
