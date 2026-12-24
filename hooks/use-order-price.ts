'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { orderApi, type CreateOrderDto, type OrderPreviewResponseDto } from '@/lib/api'

/** Only 'final' may be ordered: the backend's price together with exactly the request it priced. */
export type OrderPrice =
  | { kind: 'none' }
  | { kind: 'loading' }
  | { kind: 'failed'; error: unknown }
  | { kind: 'final'; request: CreateOrderDto; preview: OrderPreviewResponseDto }

type Answer = { key: string; outcome: Extract<OrderPrice, { kind: 'failed' | 'final' }> }

const DEBOUNCE_MS = 400

/**
 * Prices an order with POST /orders/preview, the same pipeline that creates it. An answer to any
 * other request than the current one counts as "loading". Null: nothing to price yet.
 */
export function useOrderPrice(request: CreateOrderDto | null): {
  price: OrderPrice
  /** The latest figures, possibly of the order before the last change: an estimate, never the price. */
  preview: OrderPreviewResponseDto | null
  retry: () => void
} {
  const key = request && JSON.stringify(request)
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (key === null) return
    const asked: CreateOrderDto = JSON.parse(key)
    let current = true
    const settle = (outcome: Answer['outcome']) => { if (current) setAnswer({ key, outcome }) }
    const timer = setTimeout(() => {
      orderApi.preview(asked).then(
        preview => settle({ kind: 'final', request: asked, preview }),
        (error: unknown) => settle({ kind: 'failed', error }),
      )
    }, DEBOUNCE_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [key, attempt])

  const retry = useCallback(() => {
    setAnswer(null)
    setAttempt(n => n + 1)
  }, [])

  const price = useMemo((): OrderPrice => {
    if (key === null) return { kind: 'none' }
    return answer?.key === key ? answer.outcome : { kind: 'loading' }
  }, [key, answer])

  const preview = key !== null && answer?.outcome.kind === 'final' ? answer.outcome.preview : null
  return { price, preview, retry }
}
