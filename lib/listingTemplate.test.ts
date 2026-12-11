import { describe, it, expect } from 'vitest'
import { listingTemplateFor, newVariantWeight, batchAddMessage } from './listingTemplate'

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

  it('returns null without listings', () => {
    expect(listingTemplateFor({ color: 'BLACK' }, variants, [])).toBeNull()
  })

  it('copies the price fields and never the ids', () => {
    const t = listingTemplateFor({ color: 'BLACK' }, variants, [listing(1, {
      price: 59.9, priceInputMode: 'NET', discountPrice: 49.9, currency: 'EUR', region: 'DE',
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
