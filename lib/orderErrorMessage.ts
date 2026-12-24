import type { CartItem } from '@/app/context/CartContext'
import { FetchError } from '@/lib/api/fetcher'

const STOCK_OF_ITEM = /^Insufficient stock for: (.+) — requested: \d+, available: (\d+)/
const LISTING_GONE = /^Listing (?:not found with id: (\d+)|(\d+) is (?:not active|no longer available))/
const LISTING_NOT_YET = /^Listing (\d+) is not yet available/

type OrderedItem = Pick<CartItem, 'name' | 'size' | 'defaultListingId'> & { color?: { name: string } }

/** The item as the backend names it in its stock message: "Mantel (Schwarz / M)". */
function itemLabel(items: OrderedItem[], listingId: string): string {
  const item = items.find(({ defaultListingId }) => defaultListingId === listingId)
  if (!item) return 'Ein Artikel in deinem Warenkorb'
  return `„${item.name} (${[item.color?.name, item.size].filter(Boolean).join(' / ')})“`
}

/** Why an order of these items cannot be priced or placed. The backend writes the reasons in English. */
export function orderErrorMessage(err: unknown, items: OrderedItem[] = []): string {
  if (!(err instanceof FetchError)) return 'Ein Fehler ist aufgetreten. Bitte versuche es erneut.'
  const reason = err.serverMessage ?? err.message
  if (/not yet released/i.test(reason)) {
    return 'Ein Artikel in deinem Warenkorb ist noch nicht erhältlich (Coming Soon). Bitte entferne ihn, um fortzufahren.'
  }
  const gone = LISTING_GONE.exec(reason)
  if (gone) {
    return `${itemLabel(items, gone[1] ?? gone[2])} ist nicht mehr erhältlich. Bitte entferne den Artikel aus dem Warenkorb.`
  }
  const notYet = LISTING_NOT_YET.exec(reason)
  if (notYet) {
    return `${itemLabel(items, notYet[1])} ist noch nicht erhältlich. Bitte entferne den Artikel aus dem Warenkorb.`
  }
  const [, item, available] = STOCK_OF_ITEM.exec(reason) ?? []
  if (item) {
    return available === '0'
      ? `„${item}“ ist ausverkauft. Bitte entferne den Artikel aus dem Warenkorb.`
      : `„${item}“ ist nicht mehr in dieser Menge auf Lager (verfügbar: ${available}). Bitte ändere die Menge im Warenkorb.`
  }
  if (/^Insufficient stock/.test(reason)) {
    return 'Ein Artikel ist nicht mehr in der gewünschten Menge auf Lager. Bitte prüfe deinen Warenkorb.'
  }
  return err.message
}
