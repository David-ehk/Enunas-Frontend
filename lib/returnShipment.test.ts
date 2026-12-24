import { describe, it, expect } from 'vitest'
import {
  isPostageReimbursable, customerCanEditShipment, buildReturnShipment, releaseTotal, returnsAwaitingShipment,
} from './returnShipment'
import type { ApiOrder, ReturnSummary } from '@/types/api'

// Seller pays return postage for faulty goods (Sachmangel, §439 Abs. 2 BGB): damaged, defective,
// not as described. A plain change of mind stays at the customer's cost (Widerruf).
describe('isPostageReimbursable', () => {
  it('is true for faulty-goods reasons', () => {
    expect(isPostageReimbursable('DAMAGED')).toBe(true)
    expect(isPostageReimbursable('DEFECTIVE')).toBe(true)
    expect(isPostageReimbursable('NOT_AS_DESCRIBED')).toBe(true)
  })

  it('is false for change-of-mind reasons and a missing reason', () => {
    expect(isPostageReimbursable('WRONG_SIZE')).toBe(false)
    expect(isPostageReimbursable('NO_LONGER_WANTED')).toBe(false)
    expect(isPostageReimbursable(undefined)).toBe(false)
  })
})

// The customer may add or correct the tracking number until the refund is released.
describe('customerCanEditShipment', () => {
  it('is allowed while requested or approved and nothing is released', () => {
    expect(customerCanEditShipment({ status: 'REQUESTED', refundState: null })).toBe(true)
    expect(customerCanEditShipment({ status: 'APPROVED' })).toBe(true)
  })

  it('is closed once the goods are in or a refund is released', () => {
    expect(customerCanEditShipment({ status: 'RECEIVED' })).toBe(false)
    expect(customerCanEditShipment({ status: 'REFUNDED' })).toBe(false)
    expect(customerCanEditShipment({ status: 'APPROVED', refundState: 'PENDING' })).toBe(false)
  })
})

describe('buildReturnShipment', () => {
  const base = { carrier: 'DHL', trackingNumber: '0034 0434 1234', postageCost: '', reason: 'WRONG_SIZE' }

  it('sends carrier and tracking number without spaces', () => {
    expect(buildReturnShipment(base)).toEqual({ ok: true, dto: { carrier: 'DHL', trackingNumber: '003404341234' } })
  })

  it('requires a carrier and a tracking number', () => {
    expect(buildReturnShipment({ ...base, carrier: '' })).toEqual({ ok: false, error: 'Bitte wähle den Versanddienst.' })
    expect(buildReturnShipment({ ...base, trackingNumber: '   ' })).toEqual({ ok: false, error: 'Bitte gib die Sendungsnummer ein.' })
  })

  it('rejects a tracking number longer than 64 characters', () => {
    expect(buildReturnShipment({ ...base, trackingNumber: 'A'.repeat(65) }).ok).toBe(false)
  })

  it('sends postage written with a German decimal comma for a faulty item', () => {
    expect(buildReturnShipment({ ...base, reason: 'DEFECTIVE', postageCost: '5,49' }))
      .toEqual({ ok: true, dto: { carrier: 'DHL', trackingNumber: '003404341234', postageCost: 5.49 } })
  })

  it('omits postage for a faulty item when the field is empty', () => {
    expect(buildReturnShipment({ ...base, reason: 'DAMAGED' }))
      .toEqual({ ok: true, dto: { carrier: 'DHL', trackingNumber: '003404341234' } })
  })

  it('never sends postage for a change-of-mind return', () => {
    expect(buildReturnShipment({ ...base, postageCost: '5,49' }))
      .toEqual({ ok: true, dto: { carrier: 'DHL', trackingNumber: '003404341234' } })
  })

  it('rejects postage that is not a positive amount', () => {
    expect(buildReturnShipment({ ...base, reason: 'DEFECTIVE', postageCost: 'abc' }).ok).toBe(false)
    expect(buildReturnShipment({ ...base, reason: 'DEFECTIVE', postageCost: '0' }).ok).toBe(false)
    expect(buildReturnShipment({ ...base, reason: 'DEFECTIVE', postageCost: '1,299' }).ok).toBe(false)
  })

  it('rejects postage above 100 € as a likely typo', () => {
    expect(buildReturnShipment({ ...base, reason: 'DEFECTIVE', postageCost: '549' }).ok).toBe(false)
  })
})

// The account overview reminds the customer of every open return still missing a tracking number.
describe('returnsAwaitingShipment', () => {
  const ret = (over: Partial<ReturnSummary>): ReturnSummary => ({
    id: 'r', returnNumber: 'RET-1', status: 'REQUESTED', brandId: 'b', brandName: 'Brand A',
    shipToAddress: 'Lager', orderItemIds: [], ...over,
  })
  const order = (id: string, returns: ReturnSummary[]): ApiOrder => ({
    id, orderNumber: `ENS-${id}`, status: 'RETURN_REQUESTED', currency: 'EUR', createdAt: 'x', items: [], returns,
  } as ApiOrder)

  it('lists open returns without a tracking number, with their order', () => {
    const orders = [order('1', [ret({ returnNumber: 'RET-A', reason: 'DEFECTIVE' })])]
    expect(returnsAwaitingShipment(orders)).toEqual([
      { orderId: '1', orderNumber: 'ENS-1', returnNumber: 'RET-A', brandName: 'Brand A', postageEligible: true },
    ])
  })

  it('skips returns that already have a tracking number or are past the shipping stage', () => {
    const orders = [order('1', [
      ret({ returnNumber: 'RET-A', customerTrackingNumber: '0034' }),
      ret({ returnNumber: 'RET-B', status: 'RECEIVED' }),
      ret({ returnNumber: 'RET-C', status: 'APPROVED', refundState: 'PENDING' }),
    ])]
    expect(returnsAwaitingShipment(orders)).toEqual([])
  })

  it('covers several orders and several brand returns on one order', () => {
    const orders = [
      order('1', [ret({ returnNumber: 'RET-A' }), ret({ returnNumber: 'RET-B', status: 'APPROVED', brandName: 'Brand B' })]),
      order('2', []),
      order('3', [ret({ returnNumber: 'RET-C' })]),
    ]
    expect(returnsAwaitingShipment(orders).map((r) => r.returnNumber)).toEqual(['RET-A', 'RET-B', 'RET-C'])
  })
})

// The admin decides whether the customer's postage is paid back; it goes on top of the items refund.
describe('releaseTotal', () => {
  const preview = { total: 59.9, stored: false, postageClaimed: 5.49 }

  it('adds the claimed postage only when the admin includes it', () => {
    expect(releaseTotal(preview, true)).toBe(65.39)
    expect(releaseTotal(preview, false)).toBe(59.9)
  })

  it('adds nothing when no postage was claimed', () => {
    expect(releaseTotal({ ...preview, postageClaimed: null }, true)).toBe(59.9)
  })

  it('shows a released refund as stored, never adding postage twice', () => {
    expect(releaseTotal({ ...preview, stored: true }, true)).toBe(59.9)
  })
})
