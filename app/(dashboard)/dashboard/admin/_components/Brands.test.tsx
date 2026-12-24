import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import Brands from './Brands'
import { adminApi } from '@/lib/api'
import { businessApi } from '@/lib/api/modules/businessApi'
import type { Overview, Totals } from '@/lib/business'
import type { AdminBrand } from '@/types/api'

beforeEach(() => {
  vi.spyOn(adminApi.brands, 'getAll').mockResolvedValue([
    { id: 7, brandName: 'Acme', status: 'ACTIVE' }, { id: 8, brandName: 'Leer', status: 'ACTIVE' },
  ] as unknown as AdminBrand[])
  vi.spyOn(adminApi.products, 'getAll').mockResolvedValue([])
  vi.spyOn(adminApi.payouts, 'getAll').mockResolvedValue([])
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

const row = async (brand: string) => within((await screen.findByRole('button', { name: brand })).closest('tr')!)

describe('turnover per brand', () => {
  it('is the sum of all months of the ledger, 0 for a brand without sales', async () => {
    vi.spyOn(businessApi, 'totals').mockResolvedValue({ start: '2026-10', through: '2026-12' } as unknown as Totals)
    const overview = vi.spyOn(businessApi, 'overview').mockResolvedValue({ months: [
      { month: '2026-11', brands: [{ brandId: 7, sales: 100.1 }] },
      { month: '2026-12', brands: [{ brandId: 7, sales: 20.2 }] },
    ] } as unknown as Overview)
    render(<Brands />)
    expect(await (await row('Acme')).findByText('€ 120,30')).toBeTruthy()
    expect((await row('Leer')).getByText('€ 0,00')).toBeTruthy()
    expect(overview).toHaveBeenCalledWith('2026-10', '2026-12')
  })

  it('is not available when the ledger could not be loaded, never 0', async () => {
    vi.spyOn(businessApi, 'totals').mockRejectedValue(new Error('500'))
    render(<Brands />)
    expect(await (await row('Acme')).findByText('nicht verfügbar')).toBeTruthy()
  })
})
