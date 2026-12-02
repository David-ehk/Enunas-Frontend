import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  paymentAlertsApi, resolveNoteError, resolveAlertErrorMessage, parseUtc,
  alertsByBrand, RESOLVE_NOTE_MAX,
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
