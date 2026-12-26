import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  paymentAlertsApi, resolveNoteError, resolveAlertErrorMessage, parseUtc,
  alertsByBrand, RESOLVE_NOTE_MAX, paymentAlertCopy, alertBookingText,
} from './paymentAlertsApi'
import type { PaymentAlert } from './paymentAlertsApi'
import type { ApiOrder } from '@/types/api'

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

const alert = (over: Partial<PaymentAlert> = {}): PaymentAlert => ({
  id: 1, orderId: 42, orderNumber: 'ENS-2026-ABC123', type: 'CHARGEBACK',
  providerReference: 'chb_xxx', amount: 119, detectedAt: '2026-11-30T09:15:00',
  resolvedAt: null, resolvedByAdminEmail: null, resolutionNote: null, ...over,
})

let spy: ReturnType<typeof vi.fn>
beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.test')
  spy = vi.fn().mockResolvedValue(jsonResponse([alert()]))
  vi.stubGlobal('fetch', spy)
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

const call = (i = 0) => ({ url: spy.mock.calls[i][0] as string, init: spy.mock.calls[i][1] as RequestInit })

describe('paymentAlertsApi', () => {
  it('lists open alerts', async () => {
    const list = await paymentAlertsApi.list()
    expect(call().url).toBe('https://api.test/admin/payment-alerts')
    expect(list).toHaveLength(1)
    expect(list[0].orderNumber).toBe('ENS-2026-ABC123')
  })

  it('resolves an alert with the trimmed note', async () => {
    spy.mockResolvedValue(jsonResponse(alert({ resolvedAt: '2026-12-01T10:00:00' })))
    await paymentAlertsApi.resolve(7, '  Brand informiert  ')
    expect(call().url).toBe('https://api.test/admin/payment-alerts/7/resolve')
    expect(call().init.method).toBe('POST')
    expect(JSON.parse(String(call().init.body))).toEqual({ note: 'Brand informiert' })
  })
})

describe('resolveNoteError', () => {
  it('requires a note', () => {
    expect(resolveNoteError('   ')).not.toBeNull()
  })

  it('accepts exactly 500 characters and rejects 501', () => {
    expect(RESOLVE_NOTE_MAX).toBe(500)
    expect(resolveNoteError('a'.repeat(500))).toBeNull()
    expect(resolveNoteError('a'.repeat(501))).not.toBeNull()
  })
})

describe('resolveAlertErrorMessage', () => {
  it('reports an unknown alert on 400', () => {
    expect(resolveAlertErrorMessage(400)).toBe('Warnung nicht gefunden.')
  })

  it('reports an already handled alert on 409', () => {
    expect(resolveAlertErrorMessage(409)).toBe('Diese Warnung wurde bereits als erledigt markiert.')
  })
})

describe('parseUtc', () => {
  it('reads a timestamp without offset as UTC', () => {
    expect(parseUtc('2026-11-30T09:15:00').toISOString()).toBe('2026-11-30T09:15:00.000Z')
  })

  it('reads the backend nanosecond precision (cut to milliseconds)', () => {
    expect(parseUtc('2026-11-30T09:15:00.160149451').toISOString()).toBe('2026-11-30T09:15:00.160Z')
  })

  it('keeps an explicit offset', () => {
    expect(parseUtc('2026-11-30T09:15:00+01:00').toISOString()).toBe('2026-11-30T08:15:00.000Z')
    expect(parseUtc('2026-11-30T09:15:00Z').toISOString()).toBe('2026-11-30T09:15:00.000Z')
  })
})

describe('alertsByBrand', () => {
  const order = (id: string, brandIds: (number | string)[]): ApiOrder => ({
    id, status: 'PAID', currency: 'EUR', items: [], createdAt: 'x',
    shipments: brandIds.map(b => ({ brandId: b, brandName: `B${b}`, status: 'SHIPPED' })),
  })

  it('assigns an alert to every brand on its order', () => {
    const a = alert({ id: 1, orderId: 42 })
    const map = alertsByBrand([a], [order('42', [3, 5])])
    expect(map['3']).toEqual([a])
    expect(map['5']).toEqual([a])
  })

  it('falls back to shipping snapshots when the order has no shipments', () => {
    const a = alert({ id: 2, orderId: 43 })
    const o: ApiOrder = {
      id: '43', status: 'PAID', currency: 'EUR', items: [], createdAt: 'x',
      shippingSnapshots: [{ brandId: 9, brandName: 'B9', amount: 5, currency: 'EUR', calculationMethod: 'GLOBAL_DEFAULT' }],
    }
    expect(alertsByBrand([a], [o])['9']).toEqual([a])
  })

  it('leaves out alerts whose order is unknown', () => {
    expect(alertsByBrand([alert({ orderId: 99 })], [order('42', [3])])).toEqual({})
  })
})

describe('paymentAlertCopy', () => {
  it('asks to check Mollie before a failed refund is sent again', () => {
    expect(paymentAlertCopy('ITEM_REFUND_FAILED')).toEqual({
      label: 'Erstattung fehlgeschlagen',
      text: 'Eine Erstattung ist fehlgeschlagen, oder Mollie hat sie nicht bestätigt. Vor jeder neuen Erstattung diese Zahlung in Mollie öffnen. Gibt es dort für denselben Zweck schon eine Erstattung, die ausgeführt ist oder noch wartet, oder eine Rückbuchung: nichts mehr senden. Gibt es beides nicht: Der Kunde hat das Geld nicht bekommen, den Betrag dort genau einmal erstatten. Vom Guthaben der Marke dafür nichts abziehen. Danach diese Warnung sofort als erledigt markieren. Die Erstattung in Mollie erscheint auch als Warnung „Erstattung außerhalb des Dashboards“: diese dann ebenfalls als erledigt markieren.',
    })
  })

  it('says for a chargeback and a refund made in Mollie that further refunds are blocked', () => {
    expect(paymentAlertCopy('CHARGEBACK').text).toContain('gesperrt')
    expect(paymentAlertCopy('EXTERNAL_REFUND').text).toContain('gesperrt')
  })

  it('lets a refund made in Mollie for a return stay open, even when the refund of that return had failed', () => {
    expect(paymentAlertCopy('EXTERNAL_REFUND').text).toContain('Retoure (auch wenn deren Erstattung fehlgeschlagen ist)')
  })

  it('says how long a chargeback stays open', () => {
    expect(paymentAlertCopy('CHARGEBACK').text).toContain('Die Warnung offen lassen, solange der Kunde das Geld von der Bank behält.')
  })

  it('names no button that does not exist yet', () => {
    expect(paymentAlertCopy('EXTERNAL_REFUND').text).not.toContain('Schon in Mollie erstattet')
  })

  it('claims nothing about a type it does not know', () => {
    expect(paymentAlertCopy('SOMETHING_NEW')).toEqual({ label: 'SOMETHING_NEW', text: 'Bitte prüfen.' })
  })
})

describe('alertBookingText', () => {
  const text = (over: Partial<PaymentAlert>) => alertBookingText(alert(over))

  it('says that a payout generated before the booked chargeback may still be too high', () => {
    expect(text({ bookingStatus: 'BOOKED' })).toBe('Dem Guthaben der Marke bereits abgezogen. Auszahlungen, die vor der Rückbuchung erzeugt wurden, können den Betrag noch enthalten: alle offenen, noch nicht überwiesenen Auszahlungen der Marke stornieren und neu generieren.')
  })

  it('says that a chargeback is not booked, and why', () => {
    expect(text({ bookingStatus: 'SKIPPED_PRIOR_REFUNDS' }))
      .toBe('Nicht gebucht, weil es für diese Bestellung schon eine Erstattung gab. Bitte das Guthaben der Marke prüfen.')
    expect(text({ bookingStatus: 'FAILED', bookingNote: 'Order has no brand' }))
      .toBe('Nicht gebucht: Order has no brand. Bitte das Guthaben der Marke prüfen.')
    expect(text({ bookingStatus: 'FAILED', bookingNote: null })).toBe('Nicht gebucht. Bitte das Guthaben der Marke prüfen.')
    expect(text({ bookingStatus: null })).toBe('Nicht gebucht. Bitte das Guthaben der Marke prüfen.')
  })

  it('says that a refund made in Mollie is not booked', () => {
    expect(text({ type: 'EXTERNAL_REFUND', bookingStatus: null })).toBe('Nicht gebucht. Bitte das Guthaben der Marke prüfen.')
  })

  it('gives the note of the backend for a refund with an unclear result', () => {
    expect(text({ type: 'ITEM_REFUND_FAILED', bookingStatus: null, bookingNote: 'Ergebnis unklar: Bitte zuerst in Mollie prüfen' }))
      .toBe('Ergebnis unklar: Bitte zuerst in Mollie prüfen')
  })

  it('claims nothing about the balance for other types or an unknown booking status', () => {
    expect(text({ type: 'ITEM_REFUND_FAILED', bookingStatus: null })).toBeNull()
    expect(text({ type: 'SOMETHING_NEW' })).toBeNull()
    expect(text({ bookingStatus: 'SOMETHING_NEW' })).toBeNull()
  })
})
