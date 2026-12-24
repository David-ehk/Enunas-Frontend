import { describe, expect, it } from 'vitest'
import { FetchError } from '@/lib/api'
import { orderErrorMessage } from './orderErrorMessage'

const refused = (serverMessage: string) => orderErrorMessage(new FetchError(409, serverMessage, serverMessage))

// CheckoutPricing.java and OrderService.java write these in English.
it('says in German which item is sold out or short, and what to do', () => {
  expect(refused('Insufficient stock for: Mantel (Schwarz / M) — requested: 3, available: 1'))
    .toBe('„Mantel (Schwarz / M)“ ist nicht mehr in dieser Menge auf Lager (verfügbar: 1). Bitte ändere die Menge im Warenkorb.')
  expect(refused('Insufficient stock for: Mantel (Schwarz / M) — requested: 1, available: 0'))
    .toBe('„Mantel (Schwarz / M)“ ist ausverkauft. Bitte entferne den Artikel aus dem Warenkorb.')
  expect(refused('Insufficient stock for variant 17'))
    .toBe('Ein Artikel ist nicht mehr in der gewünschten Menge auf Lager. Bitte prüfe deinen Warenkorb.')
})

describe('an item that cannot be bought', () => {
  const cart = [
    { name: 'Schal', size: 'Onesize', defaultListingId: '16' },
    { name: 'Mantel', size: 'M', color: { name: 'Schwarz' }, defaultListingId: '17' },
  ]
  const refusedIn = (reason: string) => orderErrorMessage(new FetchError(409, reason, reason), cart)

  it.each([
    'Listing 17 is not active',
    'Listing 17 is no longer available',
    'Listing not found with id: 17',
  ])('is named when it is gone: %s', (reason) => {
    expect(refusedIn(reason)).toBe('„Mantel (Schwarz / M)“ ist nicht mehr erhältlich. Bitte entferne den Artikel aus dem Warenkorb.')
  })

  it('is named when its sale has not started', () => {
    expect(refusedIn('Listing 16 is not yet available (drop: 2027-01-05T10:00)'))
      .toBe('„Schal (Onesize)“ ist noch nicht erhältlich. Bitte entferne den Artikel aus dem Warenkorb.')
  })

  it('is still explained in German when it is not in the cart any more', () => {
    expect(refusedIn('Listing 99 is not active'))
      .toBe('Ein Artikel in deinem Warenkorb ist nicht mehr erhältlich. Bitte entferne den Artikel aus dem Warenkorb.')
  })
})
