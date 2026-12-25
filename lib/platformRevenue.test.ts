import { describe, it, expect } from 'vitest'
import { isSaleAmountExact, saleAmount, countedSales, berlinDayOf, lastBerlinDays, ledgerRanges, mayMissOrders, monthsForYear, yearToDate } from './platformRevenue'
import { berlinMonth, type OverviewMonth } from './business'
import type { ApiOrder } from '@/types/api'

const order = (patch: object) => ({ id: '1', status: 'PAID', total: 105, createdAt: '2026-12-20T10:00:00', items: [], ...patch }) as unknown as ApiOrder

describe('saleAmount', () => {
  it('counts a paid order in full', () => {
    expect(saleAmount(order({}))).toBe(105)
  })

  it('takes off what was refunded for returns, but not a return still in progress', () => {
    const returns = [{ status: 'REFUNDED', refundAmount: 40.5 }, { status: 'APPROVED', refundAmount: 30 }]
    expect(saleAmount(order({ status: 'DELIVERED', returns }))).toBe(64.5)
  })

  it('takes off items that were cancelled and paid back', () => {
    const items = [{ lineTotal: 50, cancellationState: 'CANCELLED' }, { lineTotal: 50, cancellationState: 'ACTIVE' }]
    expect(saleAmount(order({ items }))).toBe(55)
  })

  it('takes a cancelled item off at what the customer paid for it, after the discount', () => {
    const items = [{ lineTotal: 100, cancellationState: 'CANCELLED' }, { lineTotal: 100, cancellationState: 'ACTIVE' }]
    // 2 x 100 with a 10 % code: 180 paid, 90 paid back.
    expect(saleAmount(order({ total: 180, subtotal: 200, discountAmount: 20, items }))).toBe(90)
  })

  it('leaves nothing of a fully refunded order, even when no return says how much', () => {
    expect(saleAmount(order({ status: 'REFUNDED' }))).toBe(0)
    expect(saleAmount(order({ status: 'REFUNDED', returns: [{ status: 'REFUNDED', refundAmount: 105 }] }))).toBe(0)
  })

  it('never goes below zero', () => {
    expect(saleAmount(order({ total: 20, returns: [{ status: 'REFUNDED', refundAmount: 25 }] }))).toBe(0)
  })
})

describe('countedSales', () => {
  it('leaves out orders that were never paid, cancelled ones and excluded test orders', () => {
    const orders = [
      order({ id: '1' }), order({ id: '2', status: 'PENDING' }), order({ id: '3', status: 'CANCELLED' }),
      order({ id: '4' }), order({ id: '5', status: 'REFUNDED' }),
    ]
    expect(countedSales(orders, new Set(['4'])).map(o => o.id)).toEqual(['1', '5'])
  })
})

describe('the last days', () => {
  it('has every calendar day once when the clocks change', () => {
    // Summer time ends on 25 Oct 2026 (a 25-hour day) and starts on 28 Mar 2027 (23 hours).
    expect(lastBerlinDays(3, new Date('2026-10-25T22:30:00Z'))).toEqual(['2026-10-23', '2026-10-24', '2026-10-25'])
    expect(lastBerlinDays(3, new Date('2027-03-28T22:30:00Z'))).toEqual(['2027-03-27', '2027-03-28', '2027-03-29'])
  })

  it('may miss orders only when the page was full and still ends inside the days asked for', () => {
    const page = (n: number, oldest: string) => Array.from({ length: n }, (_, i) => order({ createdAt: i === n - 1 ? oldest : '2026-12-20T10:00:00' }))
    expect(mayMissOrders(page(100, '2026-12-01T10:00:00'), '2026-12-01')).toBe(true)
    expect(mayMissOrders(page(100, '2026-11-30T10:00:00'), '2026-12-01')).toBe(false)
    expect(mayMissOrders(page(99, '2026-12-05T10:00:00'), '2026-12-01')).toBe(false)
    expect(mayMissOrders([], '2026-12-01')).toBe(false)
  })
})

describe('the current year', () => {
  const month = (m: string, sales: number, commission: number) => ({ month: m, sales, commission }) as OverviewMonth
  const months = [month('2026-11', 100.1, 10.1), month('2026-12', 200.2, 20.2), month('2027-01', 5, 0.5)]

  it('still counts the whole old year on 31 December at 23:30 in Berlin', () => {
    const now = berlinMonth(new Date('2026-12-31T22:30:00Z'))
    expect(yearToDate(months.slice(0, 2), now)).toEqual({ sales: 300.3, commission: 30.3 })
  })

  it('starts again on 1 January at 00:30 in Berlin, while it is still December in UTC', () => {
    const now = berlinMonth(new Date('2026-12-31T23:30:00Z'))
    expect(yearToDate(months, now)).toEqual({ sales: 5, commission: 0.5 })
  })

  it('asks for the year from January, and in January also for the month before', () => {
    expect(monthsForYear('2026-12')).toEqual({ from: '2026-01', to: '2026-12' })
    expect(monthsForYear('2027-01')).toEqual({ from: '2026-12', to: '2027-01' })
  })

  it('puts an order into the Berlin day, the backend sends UTC without a zone', () => {
    expect(berlinDayOf('2026-12-31T22:30:00')).toBe('2026-12-31')
    expect(berlinDayOf('2026-12-31T23:30:00')).toBe('2027-01-01')
    expect(berlinDayOf('2026-12-31T23:30:00Z')).toBe('2027-01-01')
  })
})

describe('ledgerRanges', () => {
  it('splits a long time into requests of at most 24 months, the most the backend answers', () => {
    expect(ledgerRanges('2026-10', '2026-12')).toEqual([{ from: '2026-10', to: '2026-12' }])
    expect(ledgerRanges('2024-11', '2026-12')).toEqual([{ from: '2025-01', to: '2026-12' }, { from: '2024-11', to: '2024-12' }])
  })
  it('is empty when nothing was sold yet', () => {
    expect(ledgerRanges(null, '2026-12')).toEqual([])
    expect(ledgerRanges('2027-01', '2026-12')).toEqual([])
  })
})

describe('isSaleAmountExact', () => {
  const withReturn = (ret: object) => isSaleAmountExact(order({ status: 'RETURN_RECEIVED', returns: [{ status: 'RECEIVED', ...ret }] }))

  it('is false while nobody knows whether Mollie paid the refund', () => {
    expect(withReturn({ refundAmount: 50, refundState: null })).toBe(false)
  })
  it('is false when a cancel paid everything back but the brand shipped meanwhile, so the order was not cancelled', () => {
    expect(isSaleAmountExact(order({ status: 'SHIPPED', refundTransactionId: 're_1' }))).toBe(false)
  })
  it('is true for a cancelled or fully refunded order with a refund id, nothing is left of it', () => {
    expect(isSaleAmountExact(order({ status: 'CANCELLED', refundTransactionId: 're_1' }))).toBe(true)
    expect(isSaleAmountExact(order({ status: 'REFUNDED', refundTransactionId: 're_1' }))).toBe(true)
  })
  it('is true for a normal order and a partly returned one, their refund id is not on the order', () => {
    const returns = [{ status: 'REFUNDED', refundAmount: 40, refundState: 'REFUNDED' }]
    expect(isSaleAmountExact(order({ refundTransactionId: null }))).toBe(true)
    expect(isSaleAmountExact(order({ status: 'DELIVERED', refundTransactionId: null, returns }))).toBe(true)
  })
  it('is true for a return without a refund yet and for one Mollie refused', () => {
    expect(withReturn({ refundAmount: null, refundState: null })).toBe(true)
    expect(withReturn({ refundAmount: 50, refundState: 'FAILED' })).toBe(true)
  })
})
