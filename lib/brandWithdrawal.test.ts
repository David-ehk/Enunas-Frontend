import { describe, it, expect } from 'vitest'
import type { ApiOrder, ApiOrderItem } from '@/types/api'
import {
  openWithdrawnItems, canShipNormally, isReadyToShip, withdrawnItemLabel, goesIntoParcel, notShippedBadge, itemReturnStatus,
} from './brandWithdrawal'

const item = (extra: Partial<ApiOrderItem> = {}): ApiOrderItem => ({ id: '1', quantity: 1, ...extra })
const open = item({ id: 'o', withdrawn: true })
const confirmed = item({ id: 'c', withdrawn: true, notShippedConfirmed: true })
const normal = item({ id: 'n' })
const cancelled = item({ id: 'x', cancellationState: 'CANCELLED' })

const order = (items: ApiOrderItem[], shipment = 'AWAITING_SHIPMENT', status = 'PAID') =>
  ({ id: '9', status, items, shipments: [{ brandId: 7, status: shipment }] }) as unknown as ApiOrder

describe('openWithdrawnItems', () => {
  it('returns withdrawn, active, unanswered items of a parcel the brand has not sent', () => {
    const pending = item({ id: 'p', withdrawn: true, cancellationState: 'PENDING' })
    expect(openWithdrawnItems(order([open, confirmed, normal, pending, cancelled]), 7)).toEqual([open])
  })

  it('is empty once the brand has shipped', () => {
    expect(openWithdrawnItems(order([open], 'SHIPPED', 'SHIPPED'), 7)).toEqual([])
  })

  it('is empty for a cancelled order', () => {
    expect(openWithdrawnItems(order([open], 'AWAITING_SHIPMENT', 'CANCELLED'), 7)).toEqual([])
  })
})

describe('canShipNormally', () => {
  it('is false while items are open', () => {
    expect(canShipNormally(order([open, normal]), 7)).toBe(false)
  })

  it('is false when every remaining item is confirmed as not shipped', () => {
    expect(canShipNormally(order([confirmed, cancelled]), 7)).toBe(false)
  })

  it('is true for a mixed order after the answer', () => {
    expect(canShipNormally(order([confirmed, normal]), 7)).toBe(true)
  })

  it('keeps the rules of brandCanShip', () => {
    expect(canShipNormally(order([normal], 'SHIPPED', 'SHIPPED'), 7)).toBe(false)
  })
})

describe('isReadyToShip ("Versandbereit")', () => {
  it('counts an order with something to answer or to ship', () => {
    expect(isReadyToShip(order([open]), 7)).toBe(true)
    expect(isReadyToShip(order([confirmed, normal]), 7)).toBe(true)
  })

  it('does not count an order whose remaining items are all confirmed as unshipped', () => {
    expect(isReadyToShip(order([confirmed, cancelled]), 7)).toBe(false)
  })
})

describe('notShippedBadge (collapsed row)', () => {
  const refunded = item({ id: 'r', withdrawn: true, notShippedConfirmed: true, cancellationState: 'CANCELLED' })

  it('says the refund is running, or done', () => {
    expect(notShippedBadge(order([confirmed, cancelled]), 7)).toBe('Storniert, Erstattung läuft')
    expect(notShippedBadge(order([refunded]), 7)).toBe('Storniert, erstattet')
    expect(notShippedBadge(order([refunded, confirmed]), 7)).toBe('Storniert, Erstattung läuft')
  })

  it('stays away while the brand still has something to ship', () => {
    expect(notShippedBadge(order([confirmed, normal]), 7)).toBeNull()
  })

  it('stays once the rest of the parcel has left', () => {
    expect(notShippedBadge(order([confirmed, normal], 'SHIPPED', 'SHIPPED'), 7)).toBe('Storniert, Erstattung läuft')
  })

  it('is null without a confirmed item', () => {
    expect(notShippedBadge(order([cancelled]), 7)).toBeNull()
  })
})

describe('goesIntoParcel', () => {
  it('takes active items, open withdrawn ones included (sent already)', () => {
    expect([normal, open, confirmed, cancelled].filter(goesIntoParcel)).toEqual([normal, open])
  })
})

describe('withdrawnItemLabel', () => {
  it('names each state', () => {
    expect(withdrawnItemLabel(open, false)).toBe('Storniert (Widerruf)')
    expect(withdrawnItemLabel(confirmed, false)).toBe('Storniert, Erstattung läuft')
    expect(withdrawnItemLabel(item({ withdrawn: true, cancellationState: 'PENDING' }), false)).toBe('Storniert, Erstattung läuft')
    expect(withdrawnItemLabel(item({ withdrawn: true, cancellationState: 'CANCELLED' }), false)).toBe('Storniert, erstattet')
    expect(withdrawnItemLabel(open, true)).toBe('Versendet, Rücksendung erwartet')
  })

  it('keeps a confirmed item as not sent after the rest of the parcel has left', () => {
    expect(withdrawnItemLabel(confirmed, true)).toBe('Storniert, Erstattung läuft')
  })

  it('follows the return of a shipped item', () => {
    expect(withdrawnItemLabel(open, true, 'APPROVED')).toBe('Versendet, Rücksendung erwartet')
    expect(withdrawnItemLabel(open, true, 'RECEIVED')).toBe('Rücksendung erhalten')
    expect(withdrawnItemLabel(open, true, 'REFUNDED')).toBe('Zurückgegeben, erstattet')
  })

  it('is null when the item was not withdrawn', () => {
    expect(withdrawnItemLabel(normal, false)).toBeNull()
    expect(withdrawnItemLabel(cancelled, false)).toBeNull()
  })
})

describe('itemReturnStatus', () => {
  // The backend sends numeric ids, oldest return first.
  const returns = [
    { id: 1, status: 'REFUNDED', orderItemIds: [41] },
    { id: 2, status: 'RECEIVED', orderItemIds: [41] },
    { id: 3, status: 'REQUESTED', orderItemIds: [42] },
  ]
  const returned = { ...order([]), returns } as unknown as ApiOrder

  it("reads the item's newest return", () => {
    expect(itemReturnStatus(returned, '41')).toBe('RECEIVED')
  })

  it('is undefined without a return for the item', () => {
    expect(itemReturnStatus(returned, '43')).toBeUndefined()
    expect(itemReturnStatus(order([]), '41')).toBeUndefined()
  })
})
