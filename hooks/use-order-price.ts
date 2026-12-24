'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { FetchError, orderApi, type CreateOrderDto, type OrderPreviewResponseDto } from '@/lib/api'
import { withTimeout } from '@/lib/withTimeout'

/** Only 'final' may be ordered: the backend's price together with exactly the request it priced. */
export type OrderPrice =
  | { kind: 'none' }
  | { kind: 'loading' }
  | { kind: 'failed'; error: unknown }
  | {
      kind: 'final'
      request: CreateOrderDto
      preview: OrderPreviewResponseDto
      /** The backend refused this code: request and preview are without it. */
      refusedCode?: string
    }

type Answer = { key: string; outcome: Extract<OrderPrice, { kind: 'failed' | 'final' }> }

const DEBOUNCE_MS = 400

/**
 * The backend answers 400 or 409 to a bad code, but also to a sold out item. Only a second price
 * without the code tells them apart; if that fails too, its error is the real one.
 */
async function priceOrder(request: CreateOrderDto): Promise<Answer['outcome']> {
  try {
    return { kind: 'final', request, preview: await orderApi.preview(request) }
  } catch (error) {
    const { discountCode, ...withoutCode } = request
    const refused = error instanceof FetchError && (error.status === 400 || error.status === 409)
    if (!discountCode || !refused) return { kind: 'failed', error }
    const priced = await priceOrder(withoutCode)
    return priced.kind === 'final' ? { ...priced, refusedCode: discountCode } : priced
  }
}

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
    const timer = setTimeout(() => {
      withTimeout(priceOrder(asked))
        .catch((error: unknown): Answer['outcome'] => ({ kind: 'failed', error }))
        .then(outcome => { if (current) setAnswer({ key, outcome }) })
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
