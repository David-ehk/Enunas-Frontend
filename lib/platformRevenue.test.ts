import { describe, it, expect } from 'vitest'
import { saleAmount, countedSales } from './platformRevenue'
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
