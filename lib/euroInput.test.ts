import { describe, it, expect } from 'vitest'
import { parseEuroInput, readListingPrices, EURO_INPUT_ERROR } from './euroInput'

describe('parseEuroInput', () => {
  it.each([
    ['1.299,00', 1299],
    ['1.299', 1299],
    ['1299', 1299],
    ['1299,5', 1299.5],
    ['49.95', 49.95],
    ['49,95', 49.95],
    ['12.345.678,90', 12345678.9],
    ['1 299,00', 1299],
    ['  1.299,00 € ', 1299],
    ['€ 49,95', 49.95],
    ['49,95 EUR', 49.95],
    ['0', 0],
    ['0,99', 0.99],
  ])('reads %j as %d', (typed, euros) => {
    expect(parseEuroInput(typed)).toBe(euros)
  })

  it.each([
    '', '   ', '€', 'abc', '-5', '49,95 USD',
    '1,299', // English thousands or a third decimal
    '1,299.00',
    '1.299.00',
    '0.299',
    '12.99,00',
    '1.2999',
    '1 29',
    '49,999',
    '49,',
    '1e3',
  ])('refuses %j instead of guessing', (typed) => {
    expect(parseEuroInput(typed)).toBeNull()
  })
})

describe('readListingPrices', () => {
  it('reads price and sale price with thousands dots', () => {
    expect(readListingPrices('1.299,00', '1.099')).toEqual({ ok: true, price: 1299, discountPrice: 1099 })
  })

  it('has no sale price when the field is blank', () => {
    expect(readListingPrices('49,95', ' ')).toEqual({ ok: true, price: 49.95, discountPrice: null })
  })

  it('refuses an unreadable price or sale price with the same clear message', () => {
    expect(readListingPrices('1,299.00', '')).toEqual({ ok: false, price: null, error: `Preis: ${EURO_INPUT_ERROR}` })
    expect(readListingPrices('1299', '1,099')).toEqual({ ok: false, price: 1299, error: `Sale-Preis: ${EURO_INPUT_ERROR}` })
  })

  it('refuses an empty or zero price', () => {
    expect(readListingPrices('', '')).toEqual({ ok: false, price: null, error: 'Gib einen Preis über 0 € ein.' })
    expect(readListingPrices('0', '')).toEqual({ ok: false, price: null, error: 'Gib einen Preis über 0 € ein.' })
  })

  it('refuses a sale price of zero or not below the price', () => {
    const error = 'Sale-Preis muss kleiner als der reguläre Preis sein (gleiche Basis).'
    for (const sale of ['0', '1.299', '1.300']) expect(readListingPrices('1.299', sale)).toEqual({ ok: false, price: 1299, error })
  })
})
