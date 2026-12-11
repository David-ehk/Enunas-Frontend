import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { taxReportApi } from './taxReportApi'
import { defaultReportYear, reportYears } from '@/lib/taxReport'

let spy: ReturnType<typeof vi.fn>
beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.test')
  localStorage.setItem('enunas_token', 'tok123')
  spy = vi.fn()
  vi.stubGlobal('fetch', spy)
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); localStorage.clear() })

const call = () => ({ url: spy.mock.calls[0][0] as string, init: spy.mock.calls[0][1] as RequestInit })

describe('taxReportApi.get', () => {
  it('requests the year with the bearer token and returns the rows', async () => {
    spy.mockResolvedValue(new Response(JSON.stringify([{ brandId: 3 }]), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    const rows = await taxReportApi.get(2026)
    expect(call().url).toBe('https://api.test/admin/tax/pstg-report?year=2026')
    expect(new Headers(call().init.headers).get('Authorization')).toBe('Bearer tok123')
    expect(rows).toEqual([{ brandId: 3 }])
  })
})

describe('taxReportApi.downloadCsv', () => {
  it('requests format=csv with the bearer token and returns the blob', async () => {
    spy.mockResolvedValue(new Response('a;b', { status: 200 }))
    const blob = await taxReportApi.downloadCsv(2026)
    expect(call().url).toBe('https://api.test/admin/tax/pstg-report?year=2026&format=csv')
    expect((call().init.headers as Record<string, string>).Authorization).toBe('Bearer tok123')
    expect(await blob.text()).toBe('a;b')
  })

  it('throws when the response is not ok', async () => {
    spy.mockResolvedValue(new Response('nope', { status: 400 }))
    await expect(taxReportApi.downloadCsv(1999)).rejects.toThrow()
  })
})

describe('defaultReportYear', () => {
  it('uses the previous year in January', () => {
    expect(defaultReportYear(new Date(2027, 0, 15))).toBe(2026)
  })
  it('uses the current year from February on', () => {
    expect(defaultReportYear(new Date(2026, 1, 1))).toBe(2026)
    expect(defaultReportYear(new Date(2026, 11, 10))).toBe(2026)
  })
})

describe('reportYears', () => {
  it('lists the current year and the two before, newest first', () => {
    expect(reportYears(new Date(2026, 11, 10))).toEqual([2026, 2025, 2024])
  })
})
