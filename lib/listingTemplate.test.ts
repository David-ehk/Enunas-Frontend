import { describe, it, expect } from 'vitest'
import { listingTemplateFor, listingPrices, newVariantWeight, batchAddMessage } from './listingTemplate'

import type { ApiListing } from '@/types/api'

const listing = (variantId: number, extra: Partial<ApiListing> = {}) =>
  ({ id: `l${variantId}`, variantId, price: 50, createdAt: '', ...extra }) as ApiListing

const variants = [
  { id: 1, color: 'BLACK', weightGrams: 300 },
  { id: 2, color: 'WHITE', weightGrams: 400 },
]

describe('listingTemplateFor', () => {
  it('prefers the listing of a variant with the same colour', () => {
    const t = listingTemplateFor({ color: 'WHITE' }, variants, [listing(1, { price: 10 }), listing(2, { price: 20 })])
    expect(t?.price).toBe(20)
  })

  it('falls back to any listing of the product', () => {
    const t = listingTemplateFor({ color: 'RED' }, variants, [listing(1, { price: 10 })])
    expect(t?.price).toBe(10)
  })

  // Enunas ships only within Germany, so no new price is created for another region.
  it('gives a new variant a price for DE even when the source is for another region', () => {
    expect(listingTemplateFor({ color: 'BLACK' }, variants, [listing(1, { region: 'EU' })])?.region).toBe('DE')
  })

  it('returns null without listings', () => {
    expect(listingTemplateFor({ color: 'BLACK' }, variants, [])).toBeNull()
  })

  it('copies the price fields on the basis they were entered, and never the ids', () => {
    const t = listingTemplateFor({ color: 'BLACK' }, variants, [listing(1, {
      price: 71.28, priceNet: 59.9, priceInputMode: 'NET', discountPrice: 59.38, discountPriceNet: 49.9,
      currency: 'EUR', region: 'DE',
      dropDate: '2026-12-24T10:00:00', availableFrom: '2026-12-01T00:00:00', availableUntil: '2027-01-01T00:00:00',
    })])
    expect(t).toEqual({
      price: 59.9, priceInputMode: 'NET', discountPrice: 49.9, currency: 'EUR', region: 'DE',
      dropDate: '2026-12-24T10:00:00', availableFrom: '2026-12-01T00:00:00', availableUntil: '2027-01-01T00:00:00',
    })
    expect(t).not.toHaveProperty('id')
    expect(t).not.toHaveProperty('variantId')
  })
})

describe('listingPrices', () => {
  it('gives the net figures in NET mode', () => {
    expect(listingPrices(listing(1, { price: 119, priceNet: 100, discountPrice: 59.5, discountPriceNet: 50 }), 'NET'))
      .toEqual({ price: 100, discountPrice: 50, priceInputMode: 'NET' })
  })

  it('falls back to GROSS when no net price is stored, so VAT is never added twice', () => {
    expect(listingPrices(listing(1, { price: 119, discountPrice: 59.5 }), 'NET'))
      .toEqual({ price: 119, discountPrice: 59.5, priceInputMode: 'GROSS' })
  })

  it('treats a sale price of 0 or less as no sale', () => {
    expect(listingPrices(listing(1, { price: 119, discountPrice: 0 }), 'GROSS'))
      .toEqual({ price: 119, discountPrice: undefined, priceInputMode: 'GROSS' })
    expect(listingPrices(listing(1, { price: 119, priceNet: 100, discountPrice: 0, discountPriceNet: 0 }), 'NET').discountPrice)
      .toBeUndefined()
  })

  it('never carries a 0 sale into the template for a new size', () => {
    const t = listingTemplateFor({ color: 'BLACK' }, variants, [listing(1, { price: 119, discountPrice: 0 })])
    expect(t?.discountPrice).toBeUndefined()
  })
})

describe('newVariantWeight', () => {
  it('takes the weight of a sibling with the same colour', () => {
    expect(newVariantWeight('WHITE', variants)).toBe(400)
  })
  it('defaults to 250', () => {
    expect(newVariantWeight('RED', variants)).toBe(250)
  })
})

describe('batchAddMessage', () => {
  it('is null when everything worked', () => {
    expect(batchAddMessage({ created: ['M', 'L'], withoutListing: [], createFailed: false })).toBeNull()
  })
  it('names created sizes and the ones without listing', () => {
    expect(batchAddMessage({ created: ['M', 'L'], withoutListing: ['L'], createFailed: false }))
      .toBe('Angelegt: M, L. Ohne Listing: L. Größe angelegt, aber noch nicht im Shop: Preis im Bearbeiten-Bereich setzen')
  })
  it('reports a create failure together with what was already created', () => {
    expect(batchAddMessage({ created: ['M', 'L'], withoutListing: [], createFailed: true }))
      .toBe('Variante konnte nicht hinzugefügt werden. Angelegt: M, L.')
  })
  it('reports a create failure when nothing was created', () => {
    expect(batchAddMessage({ created: [], withoutListing: [], createFailed: true }))
      .toBe('Variante konnte nicht hinzugefügt werden.')
  })
})

describe('listingTemplateFor with a NET source', () => {
  it('copies the net figures, not the gross ones, so VAT is not added twice', () => {
    const t = listingTemplateFor({ color: 'BLACK' }, variants, [listing(1, {
      priceInputMode: 'NET', price: 119, priceNet: 100, discountPrice: 95.2, discountPriceNet: 80,
    })])
    expect(t).toMatchObject({ price: 100, discountPrice: 80, priceInputMode: 'NET' })
  })
})
