import { expect, it } from 'vitest'
import { formatEuro, formatEuroFromCents } from './format'

it('writes euro amounts the German way, with a plain space before the sign', () => {
  expect(formatEuro(49.95)).toBe('49,95 €')
  expect(formatEuro(1299)).toBe('1.299,00 €')
  expect(formatEuroFromCents(5)).toBe('0,05 €')
})
