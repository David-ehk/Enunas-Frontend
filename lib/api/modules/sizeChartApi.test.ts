import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { sizeChartApi, sizeChartErrorMessage, MAX_UPLOAD_BYTES, uploadError } from './sizeChartApi'
import { FetchError } from '../fetcher'
import type { SizeChartRequest } from '@/lib/sizeChart'

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

const request: SizeChartRequest = {
  name: 'Tops', gender: 'MEN', kind: 'TOP', measurementType: 'BODY', isDefault: true,
  rows: [{ size: 'M', position: 0, chestMin: 96, chestMax: 103, waistMin: null, waistMax: null, hipsMin: null, hipsMax: null, shoulders: null, sleeve: null, inseam: null }],
}

let spy: ReturnType<typeof vi.fn>
beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.test')
  spy = vi.fn().mockImplementation(() => Promise.resolve(jsonResponse([])))
  vi.stubGlobal('fetch', spy)
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

const call = (i = 0) => ({
  url: spy.mock.calls[i][0] as string,
  init: spy.mock.calls[i][1] as RequestInit & { headers: Record<string, string> },
})

describe('sizeChartApi charts', () => {
  it('lists and reads the brand\'s own charts', async () => {
    await sizeChartApi.list()
    expect(call().url).toBe('https://api.test/brandpartner/size-charts')
    await sizeChartApi.get(7)
    expect(call(1).url).toBe('https://api.test/brandpartner/size-charts/7')
  })

  it('creates with POST and replaces with PUT, sending the chart as given', async () => {
    await sizeChartApi.create(request)
    expect(call().init.method).toBe('POST')
    expect(JSON.parse(String(call().init.body))).toEqual(request)
    await sizeChartApi.update(7, request)
    expect(call(1).url).toBe('https://api.test/brandpartner/size-charts/7')
    expect(call(1).init.method).toBe('PUT')
  })

  it('deletes with DELETE', async () => {
    spy.mockResolvedValue(new Response(null, { status: 204 }))
    await sizeChartApi.remove(7)
    expect(call().init.method).toBe('DELETE')
  })

  it('lists charts for the admin, optionally for one brand', async () => {
    await sizeChartApi.adminList({ brandId: 3, page: 1 })
    expect(call().url).toBe('https://api.test/admin/size-charts?brandId=3&page=1&size=50')
    await sizeChartApi.adminList({})
    expect(call(1).url).toBe('https://api.test/admin/size-charts?page=0&size=50')
  })
})

describe('sizeChartApi.extract', () => {
  const draft = { name: null, gender: null, kind: null, measurementType: 'BODY', rows: [], warnings: [], confidence: 'low' }

  it('sends a file as multipart without a JSON content type', async () => {
    spy.mockResolvedValue(jsonResponse(draft))
    const file = new File(['x'], 'guide.png', { type: 'image/png' })
    await sizeChartApi.extract({ file })
    const { url, init } = call()
    expect(url).toBe('https://api.test/brandpartner/size-charts/extract')
    expect(init.body).toBeInstanceOf(FormData)
    expect((init.body as FormData).get('file')).toBeInstanceOf(File)
    expect(init.headers['Content-Type']).toBeUndefined()
  })

  it('sends pasted text as JSON', async () => {
    spy.mockResolvedValue(jsonResponse(draft))
    await sizeChartApi.extract({ text: 'S 88-95' })
    expect(JSON.parse(String(call().init.body))).toEqual({ text: 'S 88-95' })
    expect(call().init.headers['Content-Type']).toBe('application/json')
  })
})

describe('uploadError', () => {
  const file = (type: string, size = 100) => new File([new Uint8Array(size)], 'f', { type })

  it('accepts PNG, JPG, WebP and PDF up to 10 MB', () => {
    for (const t of ['image/png', 'image/jpeg', 'image/webp', 'application/pdf']) {
      expect(uploadError(file(t))).toBeNull()
    }
  })
  it('rejects other types and files over 10 MB', () => {
    expect(uploadError(file('image/gif'))).not.toBeNull()
    expect(uploadError(file('image/png', MAX_UPLOAD_BYTES + 1))).not.toBeNull()
  })
})

describe('sizeChartApi.suggestProducts', () => {
  it('posts the query and unwraps the suggestions', async () => {
    spy.mockResolvedValue(jsonResponse({ suggestions: [{ name: 'Hoodie', description: 'Warm' }] }))
    const out = await sizeChartApi.suggestProducts({ query: 'Hoodie', category: 'CLOTHING' })
    expect(call().url).toBe('https://api.test/brandpartner/product-suggestions')
    expect(JSON.parse(String(call().init.body))).toEqual({ query: 'Hoodie', category: 'CLOTHING', language: 'de' })
    expect(out).toEqual([{ name: 'Hoodie', description: 'Warm' }])
  })
})

describe('sizeChartErrorMessage', () => {
  const err = (status: number, serverMessage: string, code?: string) =>
    new FetchError(status, 'generic', serverMessage, code)

  it('tells how many products still use a chart that cannot be deleted', () => {
    expect(sizeChartErrorMessage(err(409, '3 products use this size chart', 'SIZE_CHART_IN_USE'))).toMatch(/3 Produkt/)
  })
  it('shows why an AI draft broke the chart rules', () => {
    expect(sizeChartErrorMessage(err(422, 'Row M: chest missing', 'SIZE_CHART_DRAFT_INVALID'))).toContain('Row M: chest missing')
  })
  it('explains the daily limit, a failed AI and a timeout', () => {
    expect(sizeChartErrorMessage(err(429, 'limit', 'AI_DAILY_LIMIT'))).toMatch(/Tageslimit/)
    expect(sizeChartErrorMessage(err(502, 'bad gateway'))).toMatch(/KI/)
    expect(sizeChartErrorMessage(err(504, 'timeout'))).toMatch(/zu lange/)
  })
  it('falls back to the error\'s own message', () => {
    expect(sizeChartErrorMessage(err(400, 'x'))).toBe('generic')
    expect(sizeChartErrorMessage(new Error('boom'))).toBe('Ein Fehler ist aufgetreten.')
  })
})
