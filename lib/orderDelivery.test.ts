import { expect, it } from 'vitest'
import { orderDelivery } from './orderDelivery'

const brand = (deliveryDays: number | null) =>
  ({ kind: 'loaded', value: { cost: 5, freeShippingThreshold: null, deliveryDays } }) as const

it('takes the slowest brand, so no parcel comes later than the day shown', () => {
  expect(orderDelivery([brand(3), brand(10)])).toEqual({ kind: 'loaded', value: { deliveryDays: 10 } })
})

it('counts a brand without its own time as the end of 2–7 working days', () => {
  expect(orderDelivery([brand(3), brand(null)])).toEqual({ kind: 'loaded', value: { deliveryDays: 7 } })
  expect(orderDelivery([brand(12), brand(null)])).toEqual({ kind: 'loaded', value: { deliveryDays: 12 } })
})

it('keeps the general time when no brand has set its own', () => {
  expect(orderDelivery([brand(null), brand(null)])).toEqual({ kind: 'loaded', value: { deliveryDays: null } })
})

it('names no day while one brand is missing', () => {
  expect(orderDelivery([brand(3), { kind: 'failed' }])).toEqual({ kind: 'failed' })
  expect(orderDelivery([brand(3), { kind: 'loading' }])).toEqual({ kind: 'loading' })
})
