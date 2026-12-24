import { beforeEach, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { CreateOrderDto, OrderPreviewResponseDto } from '@/lib/api'
import { useOrderPrice } from './use-order-price'

const preview = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api', () => ({ orderApi: { preview } }))

const order = (savedAddressId: number, discountCode?: string): CreateOrderDto =>
  ({ items: [{ listingId: 5, quantity: 1 }], savedAddressId, ...(discountCode && { discountCode }) })
const priced = (total: number): OrderPreviewResponseDto =>
  ({ items: [], subtotal: total, shippingBreakdown: [], shippingTotal: 0, total, currency: 'EUR' }) as OrderPreviewResponseDto

/** One answer per request, given by the test. */
function answersOnDemand() {
  const answers: { resolve: (p: OrderPreviewResponseDto) => void; reject: (e: unknown) => void }[] = []
  preview.mockImplementation(() => new Promise((resolve, reject) => { answers.push({ resolve, reject }) }))
  return answers
}

beforeEach(() => { preview.mockReset() })

it.each([
  ['address', order(3), order(4)],
  ['discount code', order(3), order(3, 'WINTER')],
])('drops the answer for the old %s that arrives after a change', async (_what, before, after) => {
  const answers = answersOnDemand()
  const { result, rerender } = renderHook(({ request }) => useOrderPrice(request), { initialProps: { request: before } })
  await waitFor(() => expect(answers.length).toBe(1))
  rerender({ request: after })

  await act(async () => answers[0].resolve(priced(10)))
  expect(result.current.price.kind).toBe('loading')

  await waitFor(() => expect(answers.length).toBe(2))
  await act(async () => answers[1].resolve(priced(20)))
  expect(result.current.price).toEqual({ kind: 'final', request: after, preview: priced(20) })
})

it('is no longer final in the same render in which the order changes', async () => {
  preview.mockResolvedValueOnce(priced(10)).mockReturnValue(new Promise(() => {}))
  const { result, rerender } = renderHook(({ request }) => useOrderPrice(request), { initialProps: { request: order(3) } })
  await waitFor(() => expect(result.current.price.kind).toBe('final'))
  rerender({ request: order(4) })
  expect(result.current.price.kind).toBe('loading')
})

it('prices again after a failure when asked to', async () => {
  const error = new Error('down')
  preview.mockRejectedValueOnce(error).mockResolvedValue(priced(20))
  const { result } = renderHook(() => useOrderPrice(order(3)))
  await waitFor(() => expect(result.current.price).toEqual({ kind: 'failed', error }))
  act(() => result.current.retry())
  expect(result.current.price.kind).toBe('loading')
  await waitFor(() => expect(result.current.price).toEqual({ kind: 'final', request: order(3), preview: priced(20) }))
  expect(preview).toHaveBeenCalledTimes(2)
})

it('asks nothing while there is nothing to price', async () => {
  const { result } = renderHook(() => useOrderPrice(null))
  await act(() => new Promise(resolve => setTimeout(resolve, 500)))
  expect(result.current.price.kind).toBe('none')
  expect(preview).not.toHaveBeenCalled()
})
