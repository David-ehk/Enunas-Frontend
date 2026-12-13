import { describe, it, expect } from 'vitest'
import { shippingNote } from './shippingNote'

const plain = (s: string) => s.replace(/ /g, ' ')

describe('shippingNote', () => {
  it('names the brand rate', () => {
    expect(plain(shippingNote({ cost: 4.9, freeShippingThreshold: null }, 50))).toBe('zzgl. 4,90 € Versand')
  })

  it('adds the free-shipping threshold while the price is below it', () => {
    expect(plain(shippingNote({ cost: 5, freeShippingThreshold: 100 }, 99.99)))
      .toBe('zzgl. 5,00 € Versand, ab 100,00 € versandkostenfrei')
  })

  it('is free at the threshold and for a zero rate', () => {
    expect(shippingNote({ cost: 5, freeShippingThreshold: 100 }, 100)).toBe('versandkostenfrei')
    expect(shippingNote({ cost: 0, freeShippingThreshold: null }, 20)).toBe('versandkostenfrei')
  })

  it('still says that shipping is extra while the rate is unknown', () => {
    expect(shippingNote(undefined, 20)).toBe('zzgl. Versandkosten')
  })
})
