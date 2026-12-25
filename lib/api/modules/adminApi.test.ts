import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { adminApi } from './adminApi'

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

const order = { id: '1', status: 'PAID', currency: 'EUR', items: [], createdAt: 'x' }

beforeEach(() => { vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.test') })
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

describe('adminApi.orders.getById', () => {
  it('fetches a single order by id', async () => {
    const spy = vi.fn().mockResolvedValue(jsonResponse(order))
    vi.stubGlobal('fetch', spy)
    await adminApi.orders.getById('1')
    expect(spy.mock.calls[0][0]).toBe('https://api.test/admin/orders/1')
  })
})

describe('adminApi.orders.cancelItems', () => {
  it('posts orderItemIds, reason and note to /admin/orders/{id}/cancel-items', async () => {
    const spy = vi.fn().mockResolvedValue(jsonResponse(order))
    vi.stubGlobal('fetch', spy)
    await adminApi.orders.cancelItems('1', [41, 42], 'OUT_OF_STOCK', 'restocking issue')
    expect(spy.mock.calls[0][0]).toBe('https://api.test/admin/orders/1/cancel-items')
    const init = spy.mock.calls[0][1] as RequestInit
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body as string)).toEqual({ orderItemIds: [41, 42], reason: 'OUT_OF_STOCK', note: 'restocking issue' })
  })

  it('omits note when not given', async () => {
    const spy = vi.fn().mockResolvedValue(jsonResponse(order))
    vi.stubGlobal('fetch', spy)
    await adminApi.orders.cancelItems('1', [41], 'OTHER')
    const init = spy.mock.calls[0][1] as RequestInit
    expect(JSON.parse(init.body as string)).toEqual({ orderItemIds: [41], reason: 'OTHER' })
  })
})

describe('adminApi.orders.reconcileCancelItems', () => {
  it('posts claimKey, action and refundId for RECORD', async () => {
    const spy = vi.fn().mockResolvedValue(jsonResponse(order))
    vi.stubGlobal('fetch', spy)
    await adminApi.orders.reconcileCancelItems('1', 'item-cancel-ENS-2026-ABC123-uuid', 'RECORD', 're_abc')
    expect(spy.mock.calls[0][0]).toBe('https://api.test/admin/orders/1/cancel-items/reconcile')
    const init = spy.mock.calls[0][1] as RequestInit
    expect(JSON.parse(init.body as string)).toEqual({ claimKey: 'item-cancel-ENS-2026-ABC123-uuid', action: 'RECORD', refundId: 're_abc' })
  })

  it('omits refundId for RELEASE', async () => {
    const spy = vi.fn().mockResolvedValue(jsonResponse(order))
    vi.stubGlobal('fetch', spy)
    await adminApi.orders.reconcileCancelItems('1', 'item-cancel-ENS-2026-ABC123-uuid', 'RELEASE')
    const init = spy.mock.calls[0][1] as RequestInit
    expect(JSON.parse(init.body as string)).toEqual({ claimKey: 'item-cancel-ENS-2026-ABC123-uuid', action: 'RELEASE' })
  })
})

describe('adminApi safety endpoints', () => {
  it('safetyIncomplete GETs the plain array', async () => {
    const rows = [{ productId: 1, productName: 'x', brandId: 2, brandName: 'b', missingFields: ['manufacturerName'], safetyReminderSentAt: null }]
    const spy = vi.fn().mockResolvedValue(jsonResponse(rows))
    vi.stubGlobal('fetch', spy)
    expect(await adminApi.products.safetyIncomplete()).toEqual(rows)
    expect(spy.mock.calls[0][0]).toBe('https://api.test/admin/products/safety-incomplete')
  })

  it('safetyReminder POSTs to the brand and tolerates 204', async () => {
    const spy = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', spy)
    await adminApi.brands.safetyReminder('3')
    expect(spy.mock.calls[0][0]).toBe('https://api.test/admin/brands/3/safety-reminder')
    expect((spy.mock.calls[0][1] as RequestInit).method).toBe('POST')
  })
})

describe('adminApi.brands.setShippingProfile', () => {
  it('always sends all three keys, threshold null included', async () => {
    const spy = vi.fn().mockResolvedValue(jsonResponse({}))
    vi.stubGlobal('fetch', spy)
    await adminApi.brands.setShippingProfile('3', { shippingCost: 5, freeShippingThreshold: null, originCountry: 'DE' })
    expect(spy.mock.calls[0][0]).toBe('https://api.test/admin/brands/3/shipping-profile')
    const init = spy.mock.calls[0][1] as RequestInit
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(init.body as string)).toEqual({ shippingCost: 5, freeShippingThreshold: null, originCountry: 'DE' })
  })
})

describe('adminApi.brands.verifyVatId', () => {
  it('posts without a body to /admin/brands/{id}/verify-vat-id and returns the brand', async () => {
    const brand = { id: '7', brandName: 'B', status: 'APPROVED', vatIdVerifiedAt: '2026-12-10T10:00:00Z', vatIdVerificationResult: '{"ok":true}' }
    const spy = vi.fn().mockResolvedValue(jsonResponse(brand))
    vi.stubGlobal('fetch', spy)
    const res = await adminApi.brands.verifyVatId('7')
    expect(spy.mock.calls[0][0]).toBe('https://api.test/admin/brands/7/verify-vat-id')
    expect((spy.mock.calls[0][1] as RequestInit).method).toBe('POST')
    expect((spy.mock.calls[0][1] as RequestInit).body).toBeUndefined()
    expect(res.vatIdVerifiedAt).toBe('2026-12-10T10:00:00Z')
  })
})

describe('adminApi.orders.countByStatus', () => {
  it('asks for one order and answers with the total', async () => {
    const spy = vi.fn().mockResolvedValue(jsonResponse({ content: [order], totalElements: 137, totalPages: 137 }))
    vi.stubGlobal('fetch', spy)
    expect(await adminApi.orders.countByStatus('RETURN_REQUESTED')).toBe(137)
    expect(spy.mock.calls[0][0]).toBe('https://api.test/admin/orders/status/RETURN_REQUESTED?page=0&size=1')
  })
})
