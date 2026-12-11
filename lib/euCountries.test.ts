import { describe, it, expect } from 'vitest'
import { isEuCountry, COUNTRIES } from './euCountries'

describe('isEuCountry', () => {
  it('knows EU and non-EU', () => {
    expect(isEuCountry('DE')).toBe(true)
    expect(isEuCountry('US')).toBe(false)
    expect(isEuCountry('')).toBe(true)
    expect(isEuCountry(null)).toBe(true)
    expect(isEuCountry(undefined)).toBe(true)
  })
})

describe('COUNTRIES', () => {
  it('offers Germany first, each code once, and both EU and non-EU choices', () => {
    const codes = COUNTRIES.map(c => c.code)
    expect(codes[0]).toBe('DE')
    expect(new Set(codes).size).toBe(codes.length)
    expect(codes).toContain('AT')
    expect(codes).toContain('US')
    expect(COUNTRIES.find(c => c.code === 'DE')?.name).toBe('Deutschland')
  })
})
