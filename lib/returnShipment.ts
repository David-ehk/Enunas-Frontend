import type { ApiOrder, RefundPreview, ReturnSummary } from '@/types/api'

/**
 * The customer's own return parcel: carrier + tracking number, and for faulty goods the postage
 * they paid, which the admin can choose to refund on top (§439 Abs. 2 BGB — the seller bears
 * return costs for defective goods; a plain withdrawal stays at the customer's cost).
 */

export const RETURN_CARRIERS = ['DHL', 'Deutsche Post', 'Hermes', 'DPD', 'GLS', 'UPS', 'Sonstige'] as const

const FAULTY_REASONS = ['DAMAGED', 'DEFECTIVE', 'NOT_AS_DESCRIBED']
const MAX_TRACKING_LENGTH = 64
// Guards against typos such as "549" for 5,49 €; anything above needs a manual refund.
const MAX_POSTAGE_EUR = 100

export interface ReturnShipmentDto {
  carrier: string
  trackingNumber: string
  postageCost?: number
}

export type ReturnShipmentResult = { ok: true; dto: ReturnShipmentDto } | { ok: false; error: string }

export function isPostageReimbursable(reason?: string | null): boolean {
  return reason != null && FAULTY_REASONS.includes(reason)
}

export function customerCanEditShipment(r: Pick<ReturnSummary, 'status' | 'refundState'>): boolean {
  return (r.status === 'REQUESTED' || r.status === 'APPROVED') && !r.refundState
}

function parseEuro(input: string): number {
  const s = input.trim().replace(/\s|€/g, '').replace(',', '.')
  return /^\d+(\.\d{1,2})?$/.test(s) ? Number(s) : NaN
}

export function buildReturnShipment(input: {
  carrier: string
  trackingNumber: string
  postageCost: string
  reason?: string | null
}): ReturnShipmentResult {
  const carrier = input.carrier.trim()
  const trackingNumber = input.trackingNumber.replace(/\s+/g, '')
  if (!carrier) return { ok: false, error: 'Bitte wähle den Versanddienst.' }
  if (!trackingNumber) return { ok: false, error: 'Bitte gib die Sendungsnummer ein.' }
  if (trackingNumber.length > MAX_TRACKING_LENGTH) return { ok: false, error: 'Die Sendungsnummer ist zu lang.' }

  const dto: ReturnShipmentDto = { carrier, trackingNumber }
  if (isPostageReimbursable(input.reason) && input.postageCost.trim()) {
    const amount = parseEuro(input.postageCost)
    if (!(amount > 0)) return { ok: false, error: 'Bitte gib die Versandkosten als Betrag ein, z. B. 5,49.' }
    if (amount > MAX_POSTAGE_EUR) return { ok: false, error: 'Die Versandkosten wirken zu hoch — bitte prüfen.' }
    dto.postageCost = amount
  }
  return { ok: true, dto }
}

export interface ReturnAwaitingShipment {
  orderId: string
  orderNumber?: string
  returnNumber: string
  brandName: string
  postageEligible: boolean
}

/** Open returns the customer has not given a tracking number for yet — the account overview reminder. */
export function returnsAwaitingShipment(orders: ApiOrder[]): ReturnAwaitingShipment[] {
  return orders.flatMap((o) => (o.returns ?? [])
    .filter((r) => customerCanEditShipment(r) && !r.customerTrackingNumber)
    .map((r) => ({
      orderId: String(o.id),
      orderNumber: o.orderNumber,
      returnNumber: r.returnNumber,
      brandName: r.brandName,
      postageEligible: isPostageReimbursable(r.reason),
    })))
}

/** What "Erstattung freigeben" sends. A stored preview already holds any postage that was released. */
export function releaseTotal(
  preview: Pick<RefundPreview, 'total' | 'stored' | 'postageClaimed'>,
  includePostage: boolean,
): number {
  if (preview.stored || !includePostage || !preview.postageClaimed) return preview.total
  return Math.round((preview.total + preview.postageClaimed) * 100) / 100
}
