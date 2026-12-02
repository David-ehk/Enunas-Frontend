import { fetcher } from '../fetcher'
import type { ApiOrder } from '@/types/api'

/**
 * Money that went back to a customer without the app doing it: a chargeback, or a refund made
 * directly in the Mollie dashboard. An alert books nothing and does not block the brand's payout.
 *
 *   GET  /admin/payment-alerts                open alerts, newest first
 *   POST /admin/payment-alerts/{id}/resolve   { note } (required, max 500) — moves no money
 */

export type PaymentAlertType = 'CHARGEBACK' | 'EXTERNAL_REFUND'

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
    text: 'Die Bank des Kunden hat das Geld zurückgeholt. Bestellung und Auszahlung der Brand prüfen, bevor sie genehmigt wird.',
  },
  EXTERNAL_REFUND: {
    label: 'Erstattung außerhalb des Dashboards',
    text: 'Eine Erstattung wurde außerhalb des Dashboards ausgelöst. Bestellung und Guthaben der Brand wissen nichts davon.',
  },
}

export function paymentAlertCopy(type: string): { label: string; text: string } {
  return PAYMENT_ALERT_COPY[type as PaymentAlertType]
    ?? { label: type, text: 'Geld ist ohne Aktion im Dashboard an den Kunden zurückgeflossen.' }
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
