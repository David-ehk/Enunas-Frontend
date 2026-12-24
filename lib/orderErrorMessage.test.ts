import { expect, it } from 'vitest'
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
