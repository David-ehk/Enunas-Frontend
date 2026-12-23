import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { withdrawalApi } from './withdrawalApi'

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

let spy: ReturnType<typeof vi.fn>
beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.test')
  spy = vi.fn().mockResolvedValue(jsonResponse({ orderNumber: 'ENS-1', items: [] }))
  vi.stubGlobal('fetch', spy)
  vi.stubGlobal('window', {})
  vi.stubGlobal('localStorage', { getItem: () => 'tok-123' })
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

const call = (i = 0) => ({ url: spy.mock.calls[i][0] as string, init: spy.mock.calls[i][1] as RequestInit })
const authHeader = () => (call().init.headers as Record<string, string>)['Authorization']

describe('withdrawalApi.lookup', () => {
  it('posts trimmed order number and email without an Authorization header', async () => {
    await withdrawalApi.lookup('  ENS-1 ', ' a@b.de  ')
    expect(call().url).toBe('https://api.test/public/withdrawals/lookup')
    expect(call().init.method).toBe('POST')
    expect(JSON.parse(String(call().init.body))).toEqual({ orderNumber: 'ENS-1', email: 'a@b.de' })
    expect(authHeader()).toBeUndefined()
  })
})

describe('withdrawalApi.submit', () => {
  it('posts the declaration trimmed, without Authorization', async () => {
    spy.mockResolvedValue(jsonResponse({ declarationId: 7 }, 201))
    await withdrawalApi.submit({ orderNumber: ' ENS-1 ', email: ' a@b.de ', itemIds: [41, 42], note: 'x' })
    expect(call().url).toBe('https://api.test/public/withdrawals')
    expect(call().init.method).toBe('POST')
    expect(JSON.parse(String(call().init.body))).toEqual({ orderNumber: 'ENS-1', email: 'a@b.de', itemIds: [41, 42], note: 'x' })
    expect(authHeader()).toBeUndefined()
  })
})

describe('withdrawalApi.adminList', () => {
  it('requests page 0 size 50 with the admin token by default', async () => {
    spy.mockResolvedValue(jsonResponse({ content: [], totalPages: 0 }))
    await withdrawalApi.adminList()
    expect(call().url).toBe('https://api.test/admin/withdrawals?page=0&size=50')
    expect(authHeader()).toBe('Bearer tok-123')
  })

  it('passes the page number', async () => {
    spy.mockResolvedValue(jsonResponse({ content: [], totalPages: 3 }))
    await withdrawalApi.adminList(2)
    expect(call().url).toBe('https://api.test/admin/withdrawals?page=2&size=50')
  })
})

describe('withdrawalApi.adminRefund', () => {
  it('posts the chosen items and the brand-answer flag with the admin token', async () => {
    spy.mockResolvedValue(jsonResponse({ declarationId: 7, refundOpen: false }))
    await withdrawalApi.adminRefund(7, [41, 42], true)
    expect(call().url).toBe('https://api.test/admin/withdrawals/7/refund')
    expect(call().init.method).toBe('POST')
    expect(JSON.parse(String(call().init.body))).toEqual({ itemIds: [41, 42], withoutBrandAnswer: true })
    expect(authHeader()).toBe('Bearer tok-123')
  })
})
