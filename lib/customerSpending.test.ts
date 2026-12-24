import { describe, it, expect } from 'vitest'
import { customerSpending, paidOrdersByBuyer, returningBuyers } from './customerSpending'
import type { AdminCustomer, ApiOrder } from '@/types/api'

// Ids are numbers in the backend's JSON, whatever the types say.
const customer = (id: number, userId: number, totalOrders: number) => ({ id, userId, totalOrders }) as unknown as AdminCustomer
const order = (buyerId: number, status: string, total: number, more: object = {}) =>
  ({ id: `${buyerId}-${total}`, buyerId, status, total, createdAt: '2026-12-20T10:00:00', items: [], ...more }) as unknown as ApiOrder

describe('customerSpending', () => {
  it('adds up the paid orders of the buyer and deducts refunds', () => {
    const orders = [
      order(7, 'PAID', 100),
      order(7, 'DELIVERED', 50, { returns: [{ status: 'REFUNDED', refundAmount: 20 }] }),
      order(7, 'PENDING', 900),
      order(7, 'CANCELLED', 700),
      order(8, 'PAID', 11),
    ]
    expect(customerSpending(customer(1, 7, 2), paidOrdersByBuyer(orders))).toEqual({ kind: 'known', total: 130, count: 2 })
  })

  it('does not give a customer the orders of the user who has the same number', () => {
    expect(customerSpending(customer(7, 3, 0), paidOrdersByBuyer([order(7, 'PAID', 100)]))).toEqual({ kind: 'none' })
  })

  it('is unknown when not all paid orders are loaded, never a part of the sum', () => {
    expect(customerSpending(customer(1, 7, 2), paidOrdersByBuyer([order(7, 'PAID', 100)]))).toEqual({ kind: 'unknown', count: 2 })
  })
})

describe('a customer with a refund whose amount the order does not tell', () => {
  const spending = (o: ApiOrder) => customerSpending(customer(1, 7, 1), paidOrdersByBuyer([o]))
  const cancelled = { lineTotal: 30, cancellationState: 'CANCELLED' }
  const active = { lineTotal: 50, cancellationState: 'ACTIVE' }
  const brandA = { brandId: 1, amount: 4.9 }
  const brandB = { brandId: 2, amount: 4.9 }

  it('is unknown when a cancellation took the last item of a brand, its shipping went back too', () => {
    // 50 + 4,90 and 30 + 4,90 paid, 34,90 paid back: 54,90 is left, not 59,80.
    expect(spending(order(7, 'PAID', 89.8, { subtotal: 80, items: [active, cancelled], shippingSnapshots: [brandA, brandB] })))
      .toEqual({ kind: 'unknown', count: 1 })
  })

  it('is known when one of several items of the only brand was cancelled', () => {
    expect(spending(order(7, 'PAID', 84.9, { subtotal: 80, items: [active, cancelled], shippingSnapshots: [brandA] })))
      .toEqual({ kind: 'known', total: 54.9, count: 1 })
  })

  it.each([
    ['a discount and a cancelled item', { discountAmount: 8, items: [active, cancelled], shippingSnapshots: [brandA] }],
    ['a cancelled item and no word on the brands', { items: [active, cancelled] }],
    ['a cancellation that is not finished', { items: [active, { ...cancelled, cancellationState: 'PENDING' }], shippingSnapshots: [brandA] }],
    ['a return whose refund is on its way', { returns: [{ status: 'RECEIVED', refundState: 'PENDING', refundAmount: 20 }] }],
    ['a refunded return without an amount', { returns: [{ status: 'REFUNDED', refundAmount: null }] }],
  ])('is unknown with %s', (_, more) => {
    expect(spending(order(7, 'PAID', 84.9, { subtotal: 80, ...more }))).toEqual({ kind: 'unknown', count: 1 })
  })
})

describe('returningBuyers', () => {
  const now = Date.parse('2026-12-24T12:00:00Z')
  const at = (buyerId: number, status: string, createdAt: string) => order(buyerId, status, 10, { createdAt })

  it('counts buyers of the 30 days before who paid again in the last 30 days', () => {
    const orders = [
      at(1, 'PAID', '2026-12-20T10:00:00'), at(2, 'PENDING', '2026-12-20T10:00:00'),
      at(1, 'PAID', '2026-11-10T10:00:00'), at(2, 'PAID', '2026-11-10T10:00:00'), at(3, 'CANCELLED', '2026-11-10T10:00:00'),
    ]
    expect(returningBuyers(orders, now)).toEqual({ before: 2, returned: 1 })
  })

  it('is null when the loaded orders do not reach back 60 days', () => {
    const page = Array.from({ length: 100 }, () => at(1, 'PAID', '2026-12-20T10:00:00'))
    expect(returningBuyers(page, now)).toBeNull()
  })
})
