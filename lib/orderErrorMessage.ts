import { FetchError } from '@/lib/api/fetcher'

const STOCK_OF_ITEM = /^Insufficient stock for: (.+) — requested: \d+, available: (\d+)/

/** Why an order cannot be priced or placed. The backend writes these reasons in English. */
export function orderErrorMessage(err: unknown): string {
  if (!(err instanceof FetchError)) return 'Ein Fehler ist aufgetreten. Bitte versuche es erneut.'
  const reason = err.serverMessage ?? err.message
  if (/not yet released/i.test(reason)) {
    return 'Ein Artikel in deinem Warenkorb ist noch nicht erhältlich (Coming Soon). Bitte entferne ihn, um fortzufahren.'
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
