import { describe, it, expect } from 'vitest'
import { shippingLines } from './shippingNote'

const lines = (...a: Parameters<typeof shippingLines>) =>
  Object.fromEntries(Object.entries(shippingLines(...a)).map(([k, v]) => [k, v?.replace(/\s/g, ' ') ?? null]))

describe('shippingLines: what the product page says at the price and at the arrival date', () => {
  it('gives the amount with the arrival date only', () => {
    expect(lines({ cost: 5, freeShippingThreshold: null }, 69.95)).toEqual({ atPrice: null, atArrival: 'Versand 5,00 €' })
  })

  it('names the free-shipping threshold while the price is below it', () => {
    expect(lines({ cost: 5, freeShippingThreshold: 100 }, 69.95))
      .toEqual({ atPrice: null, atArrival: 'Versand 5,00 €, ab 100,00 € versandkostenfrei' })
  })

  it('says free at the price once the threshold is reached, including exactly at it', () => {
    expect(lines({ cost: 5, freeShippingThreshold: 50 }, 50)).toEqual({ atPrice: 'versandkostenfrei', atArrival: null })
  })

  it('says free at the price when the brand charges nothing', () => {
    expect(lines({ cost: 0, freeShippingThreshold: null }, 10)).toEqual({ atPrice: 'versandkostenfrei', atArrival: null })
  })

  it('still announces shipping costs when the rate is unknown', () => {
    expect(lines(undefined, 69.95)).toEqual({ atPrice: null, atArrival: 'zzgl. Versandkosten' })
  })
})
