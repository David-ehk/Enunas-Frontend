import { useEffect, useState } from 'react'
import { businessApi } from '@/lib/api/modules/businessApi'
import { berlinMonth, lastMonths, type OverviewMonth, type Totals } from '@/lib/business'

export type Loadable<T> = { kind: 'loading' } | { kind: 'ready'; data: T } | { kind: 'failed' }

const MONTHS_SHOWN = 6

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
  const { from, to } = lastMonths(berlinMonth(), MONTHS_SHOWN)
  const months: Loadable<OverviewMonth[]> = useRequest(() => businessApi.overview(from, to).then(o => o.months))
  const totals: Loadable<Totals> = useRequest(() => businessApi.totals())
  const excludedIds: Loadable<ReadonlySet<string>> = useRequest(() =>
    businessApi.listExcluded().then(rows => new Set(rows.map(r => String(r.orderId)))))
  return { months, totals, excludedIds }
}
