'use client'

import { useCallback, useEffect, useState } from 'react'
import { sizeChartApi, sizeChartErrorMessage } from '@/lib/api/modules/sizeChartApi'
import type { SizeChart } from '@/lib/sizeChart'

/** The brand's own size charts. `charts` stays empty on a failed load, with the reason in `error`. */
export function useSizeCharts() {
  const [charts, setCharts] = useState<SizeChart[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      setCharts(await sizeChartApi.list())
    } catch (e) {
      setCharts([])
      setError(sizeChartErrorMessage(e))
    } finally {
      setLoading(false)
    }
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { reload() }, [reload])

  return { charts, loading, error, reload }
}
