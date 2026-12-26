import { fetcher } from '../fetcher'
import type { ApiOrder } from '@/types/api'

/**
 * Money that moved without the app doing it (a chargeback, a refund made directly in the Mollie
 * dashboard), or a refund of the app that Mollie failed later. The backend books a chargeback against
 * the brand, see `bookingStatus`; it books nothing for the other types. No alert blocks a payout.
 *
 *   GET  /admin/payment-alerts                open alerts, newest first
 *   POST /admin/payment-alerts/{id}/resolve   { note } (required, max 500) — moves no money
 */

export type PaymentAlertType = 'CHARGEBACK' | 'EXTERNAL_REFUND' | 'ITEM_REFUND_FAILED'

export interface PaymentAlert {
  id: number
  orderId: number
  orderNumber: string
  type: PaymentAlertType | string
  providerReference: string
  amount: number
  /** UTC, sent without an offset. Read it with parseUtc. */
  detectedAt: string
  resolvedAt: string | null
  resolvedByAdminEmail: string | null
  resolutionNote: string | null
  /** BOOKED | SKIPPED_PRIOR_REFUNDS (the order already had a refund) | FAILED. Empty when nothing was booked. */
  bookingStatus?: string | null
  /** Why a booking is FAILED. On ITEM_REFUND_FAILED: the result of the refund is unclear, it may have arrived. */
  bookingNote?: string | null
}

export const RESOLVE_NOTE_MAX = 500

export const paymentAlertsApi = {
  async list(): Promise<PaymentAlert[]> {
    return fetcher<PaymentAlert[]>('/admin/payment-alerts')
  },

  async resolve(id: number, note: string): Promise<PaymentAlert> {
    return fetcher<PaymentAlert>(`/admin/payment-alerts/${id}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ note: note.trim() }),
    })
  },

  /** The alerts' orders not already in `known`, fetched one by one. Failed reads are skipped. */
  async missingOrders(alerts: PaymentAlert[], known: ApiOrder[]): Promise<ApiOrder[]> {
    const have = new Set(known.map(o => String(o.id)))
    const ids = [...new Set(alerts.map(a => String(a.orderId)))].filter(id => !have.has(id))
    const res = await Promise.all(ids.map(id => fetcher<ApiOrder>(`/admin/orders/${id}`).catch(() => null)))
    return res.filter((o): o is ApiOrder => o !== null)
  },
}

export const PAYMENT_ALERT_COPY: Record<PaymentAlertType, { label: string; text: string }> = {
  CHARGEBACK: {
    label: 'Rückbuchung',
    text: 'Die Bank des Kunden hat das Geld zurückgeholt. Bestellung und Auszahlung der Brand prüfen, bevor sie genehmigt wird. Weitere Erstattungen dieser Bestellung sind gesperrt, bis diese Warnung erledigt ist. Die Warnung offen lassen, solange der Kunde das Geld von der Bank behält.',
  },
  EXTERNAL_REFUND: {
    label: 'Erstattung außerhalb des Dashboards',
    text: 'In Mollie wurde Geld erstattet, von dem das Dashboard nichts weiß. Weitere Erstattungen dieser Bestellung sind gesperrt, bis diese Warnung erledigt ist. Nur in zwei Fällen als erledigt markieren: Es war Kulanz, oder die Erstattung gehört zu einer Warnung „Erstattung fehlgeschlagen“ oder „Erstattung unklar“ dieser Bestellung. In jedem anderen Fall, also bei Retoure (auch wenn deren Erstattung fehlgeschlagen ist), Widerruf oder Stornierung: Warnung offen lassen, nichts mehr erstatten, die Auszahlung dieser Marke zurückhalten und den Entwickler informieren.',
  },
  ITEM_REFUND_FAILED: {
    label: 'Erstattung fehlgeschlagen',
    text: 'Eine Erstattung ist fehlgeschlagen, oder Mollie hat sie nicht bestätigt. Vor jeder neuen Erstattung diese Zahlung in Mollie öffnen. Gibt es dort für denselben Zweck schon eine Erstattung, die ausgeführt ist oder noch wartet, oder eine Rückbuchung: nichts mehr senden. Gibt es beides nicht: Der Kunde hat das Geld nicht bekommen, den Betrag dort genau einmal erstatten. Vom Guthaben der Marke dafür nichts abziehen. Danach diese Warnung sofort als erledigt markieren. Die Erstattung in Mollie erscheint auch als Warnung „Erstattung außerhalb des Dashboards“: diese dann ebenfalls als erledigt markieren.',
  },
}

export function paymentAlertCopy(type: string): { label: string; text: string } {
  return PAYMENT_ALERT_COPY[type as PaymentAlertType]
    ?? { label: type, text: 'Bitte prüfen.' }
}

/** The backend's note on a refund whose result is unclear. It replaces the text for a failed refund. */
export function unclearRefundNote(alert: PaymentAlert): string | null {
  return (alert.type === 'ITEM_REFUND_FAILED' && alert.bookingNote) || null
}

/**
 * Whether the amount is already taken from the brand's balance, or the note on an unclear refund.
 * Null when the alert does not say.
 */
export function alertBookingText(alert: PaymentAlert): string | null {
  if (alert.type !== 'CHARGEBACK' && alert.type !== 'EXTERNAL_REFUND') return unclearRefundNote(alert)
  switch (alert.bookingStatus ?? 'NONE') {
    case 'BOOKED': return 'Dem Guthaben der Marke bereits abgezogen. Auszahlungen, die vor der Rückbuchung erzeugt wurden, können den Betrag noch enthalten: alle offenen, noch nicht überwiesenen Auszahlungen der Marke stornieren und neu generieren.'
    case 'SKIPPED_PRIOR_REFUNDS': return 'Nicht gebucht, weil es für diese Bestellung schon eine Erstattung gab. Bitte das Guthaben der Marke prüfen.'
    case 'FAILED': return `Nicht gebucht${alert.bookingNote ? `: ${alert.bookingNote}` : ''}. Bitte das Guthaben der Marke prüfen.`
    case 'NONE': return 'Nicht gebucht. Bitte das Guthaben der Marke prüfen.'
    default: return null
  }
}

/** Null when the note can be sent, otherwise the message to show. */
export function resolveNoteError(note: string): string | null {
  const n = note.trim()
  if (!n) return 'Bitte kurz notieren, was getan wurde.'
  if (n.length > RESOLVE_NOTE_MAX) return `Höchstens ${RESOLVE_NOTE_MAX} Zeichen.`
  return null
}

export function resolveAlertErrorMessage(status: number): string {
  switch (status) {
    case 400: return 'Warnung nicht gefunden.'
    case 409: return 'Diese Warnung wurde bereits als erledigt markiert.'
    default:  return 'Als erledigt markieren fehlgeschlagen. Bitte erneut versuchen.'
  }
}

/** The backend sends UTC without an offset; a bare ISO string would otherwise parse as local time. */
export function parseUtc(ts: string): Date {
  // The backend sends nanoseconds; Date only guarantees parsing up to milliseconds.
  const ms = ts.replace(/(\.\d{3})\d+/, '$1')
  return new Date(/(Z|[+-]\d{2}:?\d{2})$/.test(ms) ? ms : `${ms}Z`)
}

function brandIdsOf(order: ApiOrder): string[] {
  const ids = order.shipments?.length
    ? order.shipments.map(s => s.brandId)
    : (order.shippingSnapshots ?? []).map(s => s.brandId)
  return [...new Set(ids.map(String))]
}

/** Open alerts per brand id, via the brands on each alert's order. Alerts with an unknown order are left out. */
export function alertsByBrand(alerts: PaymentAlert[], orders: ApiOrder[]): Record<string, PaymentAlert[]> {
  const byId = new Map(orders.map(o => [String(o.id), o]))
  const out: Record<string, PaymentAlert[]> = {}
  for (const a of alerts) {
    const order = byId.get(String(a.orderId))
    if (!order) continue
    for (const b of brandIdsOf(order)) (out[b] ??= []).push(a)
  }
  return out
}
