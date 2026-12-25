import { describe, it, expect } from 'vitest'
import { parsePercentInput, percentInputText } from './percentInput'

describe('parsePercentInput', () => {
  it.each([['10', 0.1], ['7', 0.07], ['12,5', 0.125], ['12.5', 0.125], [' 15 % ', 0.15], ['1', 0.01]])(
    'reads %j as the fraction %d', (typed, fraction) => {
      expect(parsePercentInput(typed)).toBe(fraction)
    })

  it.each(['', 'abc', '-5', '0', '10,555', '1.000'])('refuses %j', typed => {
    expect(parsePercentInput(typed)).toBeNull()
  })

  it('refuses the old way of writing 10 %, instead of making a 0.1 % code', () => {
    expect(parsePercentInput('0.1')).toBeNull()
    expect(parsePercentInput('0,15')).toBeNull()
  })
})

describe('percentInputText', () => {
  it('shows a stored fraction the way it is typed', () => {
    expect([0.1, 0.07, 0.125, 0.29].map(percentInputText)).toEqual(['10', '7', '12,5', '29'])
  })
})
