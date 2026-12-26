import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { discountsApi } from './discountsApi'

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

const created = { id: 7, code: 'E2E0930', percent: 10, active: true }

beforeEach(() => { vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.test') })
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

// Production, 30 Sep 2026: POST /brand/discounts rejects the whole request with
// 400 "Unknown field: active", so no brand could create any discount code.
describe('discountsApi.brand.create', () => {
  it('does not send `active` to POST /brand/discounts', async () => {
    const spy = vi.fn().mockResolvedValue(jsonResponse(created))
    vi.stubGlobal('fetch', spy)
    await discountsApi.brand.create({ code: 'E2E0930', percent: 10, active: true })
    const [url, init] = spy.mock.calls[0]
    expect(url).toBe('https://api.test/brand/discounts')
    expect(JSON.parse(init.body)).toEqual({ code: 'E2E0930', percent: 10 })
  })

  it('still honours an inactive code by deactivating it right after creation', async () => {
    const spy = vi.fn()
      .mockResolvedValueOnce(jsonResponse(created))
      .mockResolvedValueOnce(jsonResponse({ ...created, active: false }))
    vi.stubGlobal('fetch', spy)
    const result = await discountsApi.brand.create({ code: 'E2E0930', percent: 10, active: false })
    expect(spy).toHaveBeenCalledTimes(2)
    expect(spy.mock.calls[1][0]).toBe('https://api.test/brand/discounts/7')
    expect(JSON.parse(spy.mock.calls[1][1].body)).toEqual({ active: false })
    expect(result.active).toBe(false)
  })
})

// CreateDiscountDto is the same class for both endpoints, so the admin gets the same 400.
describe('discountsApi.admin.create', () => {
  it('creates an inactive code without sending `active` to POST /admin/discounts', async () => {
    const spy = vi.fn()
      .mockResolvedValueOnce(jsonResponse(created))
      .mockResolvedValueOnce(jsonResponse({ ...created, active: false }))
    vi.stubGlobal('fetch', spy)
    const result = await discountsApi.admin.create({ code: 'E2E0930', percent: 10, active: false })
    expect(spy.mock.calls[0][0]).toBe('https://api.test/admin/discounts')
    expect(JSON.parse(spy.mock.calls[0][1].body)).toEqual({ code: 'E2E0930', percent: 10 })
    expect(spy.mock.calls[1][0]).toBe('https://api.test/admin/discounts/7')
    expect(JSON.parse(spy.mock.calls[1][1].body)).toEqual({ active: false })
    expect(result.active).toBe(false)
  })

  it('answers with the still active code when switching it off fails', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(jsonResponse(created))
      .mockResolvedValue(jsonResponse({ message: 'kaputt' }, 500)))
    const result = await discountsApi.admin.create({ code: 'E2E0930', percent: 10, active: false })
    expect(result).toEqual(created)
  })
})

describe('discountsApi.admin decisions', () => {
  // ApproveDiscountDto: the version the admin has seen; the backend refuses an outdated one.
  it('approves with the version that was seen', async () => {
    const spy = vi.fn().mockResolvedValue(jsonResponse(created))
    vi.stubGlobal('fetch', spy)
    await discountsApi.admin.approve(3, 7)
    expect(spy.mock.calls[0][0]).toBe('https://api.test/admin/discounts/3/approve')
    expect(spy.mock.calls[0][1].method).toBe('POST')
    expect(spy.mock.calls[0][1].body).toBe('{"version":7}')
  })

  it('blocks without a body', async () => {
    const spy = vi.fn().mockResolvedValue(jsonResponse(created))
    vi.stubGlobal('fetch', spy)
    await discountsApi.admin.block(3)
    expect(spy.mock.calls[0][0]).toBe('https://api.test/admin/discounts/3/block')
    expect(spy.mock.calls[0][1].method).toBe('POST')
    expect(spy.mock.calls[0][1].body).toBeUndefined()
  })
})
