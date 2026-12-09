import { describe, it, expect } from 'vitest'
import { applyOrderView, orderFilterCounts, pageOf, ORDERS_PER_PAGE } from './orderListView'
import type { ApiOrder } from '@/types/api'

const order = (id: string, over: Partial<ApiOrder> = {}): ApiOrder => ({
  id, orderNumber: `ENS-${id}`, status: 'PAID', currency: 'EUR', createdAt: '2026-10-01T10:00:00Z',
  total: 50, items: [{ id: `${id}-i`, quantity: 1, productName: 'Tee' }], ...over,
} as ApiOrder)

const ids = (orders: ApiOrder[]) => orders.map((o) => o.id)

describe('sorting', () => {
  const orders = [
    order('a', { createdAt: '2026-09-01T10:00:00Z', total: 120 }),
    order('b', { createdAt: '2026-11-01T10:00:00Z', total: 40 }),
    order('c', { createdAt: '2026-10-01T10:00:00Z', total: 300 }),
  ]

  it('shows the newest order first by default', () => {
    expect(ids(applyOrderView(orders, 'alle', 'neueste'))).toEqual(['b', 'c', 'a'])
  })

  it('can show the oldest order first', () => {
    expect(ids(applyOrderView(orders, 'alle', 'aelteste'))).toEqual(['a', 'c', 'b'])
  })

  it('sorts by amount, highest or lowest first', () => {
    expect(ids(applyOrderView(orders, 'alle', 'hoechster'))).toEqual(['c', 'a', 'b'])
    expect(ids(applyOrderView(orders, 'alle', 'niedrigster'))).toEqual(['b', 'a', 'c'])
  })

  it('falls back to totalAmount and breaks amount ties by newest', () => {
    const tie = [
      order('old', { total: undefined, totalAmount: 80, createdAt: '2026-09-01T10:00:00Z' }),
      order('new', { total: 80, createdAt: '2026-10-01T10:00:00Z' }),
    ]
    expect(ids(applyOrderView(tie, 'alle', 'hoechster'))).toEqual(['new', 'old'])
  })

  it('never mutates the input list', () => {
    const copy = [...orders]
    applyOrderView(orders, 'alle', 'hoechster')
    expect(orders).toEqual(copy)
  })
})

describe('filters', () => {
  const orders = [
    order('paid', { status: 'PAID' }),
    order('shipped', { status: 'SHIPPED' }),
    order('delivered', { status: 'DELIVERED' }),
    order('ret', { status: 'RETURN_REQUESTED', returns: [{ returnNumber: 'R1', status: 'REQUESTED', orderItemIds: ['ret-i'], items: [{ orderItemId: 'ret-i', quantityReturned: 1 }] } as never] }),
    order('refunded', { status: 'REFUNDED' }),
    order('cancelled', { status: 'CANCELLED' }),
  ]

  it('"Unterwegs" holds orders not yet delivered', () => {
    expect(ids(applyOrderView(orders, 'unterwegs', 'neueste')).sort()).toEqual(['paid', 'shipped'])
  })

  it('"Rückgabe möglich" holds delivered orders with units left to return', () => {
    expect(ids(applyOrderView(orders, 'rueckgabe', 'neueste'))).toEqual(['delivered'])
  })

  it('"Retouren" holds orders with a return or a refund', () => {
    expect(ids(applyOrderView(orders, 'retouren', 'neueste')).sort()).toEqual(['refunded', 'ret'])
  })

  it('"Storniert" holds cancelled orders', () => {
    expect(ids(applyOrderView(orders, 'storniert', 'neueste'))).toEqual(['cancelled'])
  })

  it('counts every filter, "Alle" included', () => {
    expect(orderFilterCounts(orders)).toEqual({ alle: 6, unterwegs: 2, rueckgabe: 1, retouren: 2, storniert: 1 })
  })
})

describe('pageOf', () => {
  it('cuts the list into pages of 10 and reports the page count', () => {
    const orders = Array.from({ length: 23 }, (_, i) => order(String(i)))
    expect(ORDERS_PER_PAGE).toBe(10)
    expect(pageOf(orders, 2)).toEqual({ items: orders.slice(20), totalPages: 3, page: 2 })
  })

  it('clamps a page that no longer exists after filtering', () => {
    const orders = Array.from({ length: 4 }, (_, i) => order(String(i)))
    expect(pageOf(orders, 3)).toEqual({ items: orders, totalPages: 1, page: 0 })
  })
})
