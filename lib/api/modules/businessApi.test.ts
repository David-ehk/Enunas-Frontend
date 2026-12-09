import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { businessApi, entriesQuery } from './businessApi'
import { FetchError } from '../fetcher'

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

let spy: ReturnType<typeof vi.fn>
beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.test')
  localStorage.setItem('enunas_token', 'tok')
  spy = vi.fn().mockResolvedValue(jsonResponse([]))
  vi.stubGlobal('fetch', spy)
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); localStorage.clear() })

const call = (i = 0) => ({ url: spy.mock.calls[i][0] as string, init: spy.mock.calls[i][1] as RequestInit })
const B = 'https://api.test/admin/business'

describe('entriesQuery', () => {
  it('leaves out empty filters and sends includeVoided only when on', () => {
    expect(entriesQuery({})).toBe('')
    expect(entriesQuery({ type: 'COST', from: '2026-11', to: '2026-12', supplier: '', includeVoided: false })).toBe('?type=COST&from=2026-11&to=2026-12')
    expect(entriesQuery({ paidPrivately: true, includeVoided: true, channel: 'meta ads' })).toBe('?channel=meta+ads&paidPrivately=true&includeVoided=true')
  })
})

describe('businessApi', () => {
  it('reads the overview for a range and the totals', async () => {
    spy.mockImplementation(async () => jsonResponse({ months: [] }))
    await businessApi.overview('2026-11', '2026-12')
    await businessApi.totals()
    expect(call(0).url).toBe(`${B}/overview?from=2026-11&to=2026-12`)
    expect(call(1).url).toBe(`${B}/totals`)
  })

  it('creates with POST and edits with PATCH on the same body', async () => {
    spy.mockImplementation(async () => jsonResponse({ id: 7 }))
    const body = { type: 'COST', supplier: 'Shopify' } as never
    await businessApi.createEntry(body)
    await businessApi.updateEntry(7, body)
    expect(call(0).url).toBe(`${B}/entries`)
    expect(call(0).init.method).toBe('POST')
    expect(call(1).url).toBe(`${B}/entries/7`)
    expect(call(1).init.method).toBe('PATCH')
  })

  it('voids with a trimmed reason', async () => {
    spy.mockResolvedValue(jsonResponse({ id: 7 }))
    await businessApi.voidEntry(7, '  Doppelt erfasst ')
    expect(call().url).toBe(`${B}/entries/7/void`)
    expect(JSON.parse(String(call().init.body))).toEqual({ reason: 'Doppelt erfasst' })
  })

  it('confirms a recurring cost and un-excludes an order', async () => {
    spy.mockResolvedValueOnce(jsonResponse({ id: 9 })).mockResolvedValueOnce(new Response(null, { status: 204 }))
    await businessApi.confirmRecurring(3, { month: '2026-12', amount: 0, entryDate: null, vatAmount: null, invoiceNumber: null, note: null })
    await businessApi.unexcludeOrder(42)
    expect(call(0).url).toBe(`${B}/recurring-costs/3/confirm`)
    expect(JSON.parse(String(call(0).init.body)).amount).toBe(0)
    expect(call(1).url).toBe(`${B}/excluded-orders/42`)
    expect(call(1).init.method).toBe('DELETE')
  })

  it('downloads the monthly export with the admin token', async () => {
    spy.mockResolvedValue(new Response('zip', {
      status: 200, headers: { 'Content-Disposition': 'attachment; filename="business-2026-11.zip"' },
    }))
    const file = await businessApi.exportMonth('2026-11')
    expect(call().url).toBe(`${B}/export?month=2026-11`)
    expect((call().init.headers as Record<string, string>).Authorization).toBe('Bearer tok')
    expect(file.filename).toBe('business-2026-11.zip')
    expect(await file.blob.text()).toBe('zip')
  })

  it('downloads the entries CSV with the list filters', async () => {
    spy.mockResolvedValue(new Response('id;type', { status: 200 }))
    const file = await businessApi.entriesCsv({ type: 'INCOME' })
    expect(call().url).toBe(`${B}/entries.csv?type=INCOME`)
    expect(file.filename).toBe('entries.csv')
  })

  it('raises a FetchError with the status when a download fails', async () => {
    spy.mockResolvedValue(jsonResponse({ status: 400, message: 'bad month' }, 400))
    await expect(businessApi.exportMonth('x')).rejects.toBeInstanceOf(FetchError)
  })
})
