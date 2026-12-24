import { describe, expect, it } from 'vitest'
import { anonymousPath, withoutPersonalUrls } from './analyticsUrl'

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

describe('withoutPersonalUrls', () => {
  it('cleans every address in an event, also the ones PostHog adds itself', () => {
    const event = {
      event: '$pageleave',
      properties: {
        $current_url: 'https://enunas.com/account?bestellung=ENS-1',
        $pathname: '/orders/ENS-1/confirmation',
        $session_entry_url: 'https://enunas.com/sendungsverfolgung?tracking=123',
        $prev_pageview_pathname: '/orders/ENS-1/confirmation',
        $referrer: 'https://enunas.com/widerruf?order=ENS-1',
        term: 'mantel?',
        price: 5,
      },
      $set_once: { $initial_current_url: 'https://enunas.com/account?bestellung=ENS-1' },
    }
    expect(withoutPersonalUrls(event)).toEqual({
      event: '$pageleave',
      properties: {
        $current_url: 'https://enunas.com/account',
        $pathname: '/orders/_/confirmation',
        $session_entry_url: 'https://enunas.com/sendungsverfolgung',
        $prev_pageview_pathname: '/orders/_/confirmation',
        $referrer: 'https://enunas.com/widerruf',
        term: 'mantel?',
        price: 5,
      },
      $set_once: { $initial_current_url: 'https://enunas.com/account' },
    })
  })

  it('passes a dropped event on', () => {
    expect(withoutPersonalUrls(null)).toBeNull()
  })
})
