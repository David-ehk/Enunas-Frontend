import { describe, expect, it } from 'vitest'
import { anonymousPath, withoutPersonalData } from './analyticsUrl'

describe('anonymousPath', () => {
  it('drops the query and the hash, which can hold an e-mail or an order number', () => {
    expect(anonymousPath('https://enunas.com/dashboard/verify?email=a%40b.de#x')).toBe('https://enunas.com/dashboard/verify')
    expect(anonymousPath('/widerruf?order=ENS-2026-1')).toBe('/widerruf')
  })

  it('masks the order number in the path', () => {
    expect(anonymousPath('https://enunas.com/orders/ENS-2026-1/confirmation')).toBe('https://enunas.com/orders/_/confirmation')
    expect(anonymousPath('/orders/ENS-2026-1/confirmation')).toBe('/orders/_/confirmation')
    expect(anonymousPath('/mock-checkout/77')).toBe('/mock-checkout/_')
  })

  it('leaves product pages readable', () => {
    expect(anonymousPath('https://enunas.com/bekleidung/marke/mantel')).toBe('https://enunas.com/bekleidung/marke/mantel')
  })
})

describe('withoutPersonalData', () => {
  it('sends only what the privacy policy names, with clean addresses', () => {
    const event = {
      event: 'search',
      properties: {
        token: 'phc_test',
        distinct_id: 'random',
        $browser: 'Safari',
        $current_url: 'https://enunas.com/account?bestellung=ENS-1',
        $pathname: '/orders/ENS-1/confirmation',
        term: 'mantel?',
        price: 5,
        gclid: 'ad-click',
        utm_source: null,
        ph_keyword: 'mantel',
        $referrer: 'https://enunas.com/widerruf?order=ENS-1',
        $session_entry_url: 'https://enunas.com/sendungsverfolgung?tracking=123',
        $something_new: 'added by a later version of the library',
      },
      $set: { email: 'a@b.de' },
      $set_once: { $initial_gclid: 'ad-click' },
    }
    expect(withoutPersonalData(event)).toEqual({
      event: 'search',
      properties: {
        token: 'phc_test',
        distinct_id: 'random',
        $browser: 'Safari',
        $current_url: 'https://enunas.com/account',
        $pathname: '/orders/_/confirmation',
        term: 'mantel?',
        price: 5,
      },
    })
  })

  it('passes a dropped event on', () => {
    expect(withoutPersonalData(null)).toBeNull()
  })
})
