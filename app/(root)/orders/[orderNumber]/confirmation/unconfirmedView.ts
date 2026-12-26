import { formatEuro } from '@/lib/format'
import type { PaymentOutcome } from '@/lib/paymentOutcome'

/** 'checking': no answer yet. 'charged': Apple Pay took the money, the webhook is still missing. */
export type UnconfirmedState = 'checking' | 'charged' | Exclude<PaymentOutcome, 'confirmed'>

interface UnconfirmedView {
  heading: string
  body: string
  /** Where the main link leads: the customer's orders, or back to shopping. */
  next: 'orders' | 'cart'
  canRecheck: boolean
}

/** What the confirmation page says while the order is not paid, or never will be. */
export function unconfirmedView(
  state: UnconfirmedState,
  { total, cartEmptied }: { total: number | null | undefined; cartEmptied: boolean },
): UnconfirmedView {
  const views: Record<UnconfirmedState, UnconfirmedView> = {
    checking: {
      heading: 'Zahlung wird geprüft…',
      body: 'Einen Moment bitte — wir warten auf die Bestätigung deiner Zahlung.',
      next: 'orders',
      canRecheck: false,
    },
    charged: {
      heading: 'Bestellung eingegangen.',
      body: 'Wir bestätigen noch deine Zahlung und schicken dir eine E-Mail, sobald sie eingegangen ist. Bitte bezahle nicht erneut.',
      next: 'orders',
      canRecheck: true,
    },
    'awaiting-transfer': {
      heading: 'Wir warten auf deine Überweisung.',
      body: `Deine Bestellung ist eingegangen. Bitte überweise ${total != null ? formatEuro(total) : 'den Betrag'} mit den Zahlungsdaten, die dir beim Bezahlen angezeigt wurden. Eine Überweisung kann einige Tage dauern. Sobald das Geld da ist, bekommt die Marke deine Bestellung. Bitte bestelle nicht noch einmal.`,
      next: 'orders',
      canRecheck: true,
    },
    processing: {
      heading: 'Zahlung noch nicht bestätigt.',
      body: 'Wir haben vom Zahlungsanbieter noch keine Bestätigung. Hast du bezahlt, bestelle bitte nicht noch einmal und prüfe den Status in ein paar Minuten erneut. Hast du die Zahlung abgebrochen, stornieren wir die Bestellung, sobald der Zahlungsanbieter die Zahlung beendet. Dann wird nichts abgebucht und du musst nichts weiter tun.',
      next: 'cart',
      canRecheck: true,
    },
    failed: {
      heading: 'Zahlung nicht abgeschlossen.',
      body: `Diese Bestellung wurde storniert, weil die Zahlung nicht zustande kam. Es wurde nichts abgebucht${cartEmptied ? '.' : ', und deine Artikel liegen weiterhin im Warenkorb.'}`,
      next: 'cart',
      canRecheck: false,
    },
    refunded: {
      heading: 'Bestellung storniert',
      body: 'Deine Bestellung wurde storniert. Die Zahlung ist eingegangen, die Bestellung konnte aber nicht erfüllt werden. Der vollständige Betrag wird auf deine ursprüngliche Zahlungsmethode erstattet (5–10 Werktage).',
      next: 'cart',
      canRecheck: false,
    },
    unknown: {
      heading: 'Status nicht verfügbar.',
      body: 'Wir konnten den Status deiner Bestellung gerade nicht laden. Unter „Meine Bestellungen” siehst du, ob die Zahlung eingegangen ist.',
      next: 'orders',
      canRecheck: true,
    },
  }
  return views[state]
}
