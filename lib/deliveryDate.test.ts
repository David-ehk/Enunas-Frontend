import { describe, it, expect } from 'vitest'
import { deliveryDate, formatDeliveryDate, parseDeliveryDays } from './deliveryDate'

const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 15, 0)
const arrival = (from: Date, days: number) => formatDeliveryDate(deliveryDate(from, days))

describe('deliveryDate', () => {
  it('counts working days from the next day on', () => {
    expect(arrival(day(2026, 12, 13), 5)).toBe('Freitag, 18. Dezember') // ordered on a Sunday
  })

  it('skips the weekend and the Christmas holidays', () => {
    expect(arrival(day(2026, 12, 23), 2)).toBe('Montag, 28. Dezember')
  })

  it('skips the Easter holidays, which move every year', () => {
    expect(arrival(day(2027, 3, 25), 1)).toBe('Dienstag, 30. März')
  })

  it('skips Ascension and Whit Monday', () => {
    expect(arrival(day(2027, 5, 5), 1)).toBe('Freitag, 7. Mai')
    expect(arrival(day(2027, 5, 14), 1)).toBe('Dienstag, 18. Mai')
  })
})

describe('parseDeliveryDays', () => {
  it('takes whole days from 1 to 60', () => {
    expect(parseDeliveryDays(' 5 ')).toBe(5)
    expect(parseDeliveryDays('60')).toBe(60)
  })

  it('rejects everything else', () => {
    for (const raw of ['', '0', '61', '2,5', '-1', 'fünf']) expect(parseDeliveryDays(raw)).toBeNull()
  })
})
