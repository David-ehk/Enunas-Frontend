import { describe, it, expect } from 'vitest'
import { buildOrderRequest, draftOrder } from './orderRequest'
import type { AddressSelection } from './address'

const items = [{ defaultListingId: '455', quantity: 2 }]
const saved: AddressSelection = { mode: 'saved', id: 5 }

describe('buildOrderRequest', () => {
  it('maps cart lines and a saved address', () => {
    expect(buildOrderRequest(items, saved, '', null)).toEqual({
      items: [{ listingId: 455, quantity: 2 }],
      savedAddressId: 5,
    })
  })

  it('sends the offer alone, never together with a discount code', () => {
    const request = buildOrderRequest(items, saved, 'SAVE20', 123)
    expect(request.upsellOfferId).toBe(123)
    expect('discountCode' in request).toBe(false)
  })

  it('sends the trimmed code when no offer is applied', () => {
    const request = buildOrderRequest(items, saved, '  SAVE20 ', null)
    expect(request.discountCode).toBe('SAVE20')
    expect('upsellOfferId' in request).toBe(false)
  })

  it('sends a one-off address instead of a saved id', () => {
    const address = {
      firstName: 'A', lastName: 'B', street: 'Weg', houseNumber: '1', addressLine2: '',
      postalCode: '10115', city: 'Berlin', country: 'DE', phone: '',
    }
    const request = buildOrderRequest(items, { mode: 'new', address, savedToBook: false }, '', null)
    expect(request.shippingAddress).toMatchObject({ street: 'Weg', city: 'Berlin' })
    expect('savedAddressId' in request).toBe(false)
  })
})

describe('draftOrder', () => {
  const draft = (change: Partial<Parameters<typeof draftOrder>[0]>) => draftOrder({
    isAuthenticated: true, items: [{ name: 'Mantel', defaultListingId: '5', quantity: 1 }],
    address: { mode: 'saved', id: 3 }, discountCode: '', upsellOfferId: null, ...change,
  })

  it('names the first thing that is missing, and is ready when nothing is', () => {
    expect(draft({ isAuthenticated: false, address: null })).toEqual({ kind: 'sign-in' })
    expect(draft({ address: null })).toEqual({ kind: 'address' })
    expect(draft({ items: [{ name: 'Alt', quantity: 1 }] })).toEqual({ kind: 'listing', itemName: 'Alt' })
    expect(draft({ items: [] })).toEqual({ kind: 'empty' })
    expect(draft({})).toEqual({ kind: 'ready', request: { items: [{ listingId: 5, quantity: 1 }], savedAddressId: 3 } })
  })
})
