import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import Brands from './Brands'
import { adminApi } from '@/lib/api'
import { businessApi } from '@/lib/api/modules/businessApi'
import type { Overview, Totals } from '@/lib/business'
import type { AdminApiProduct, AdminBrand, ApiOrder } from '@/types/api'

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

describe('the finance panel of a brand', () => {
  const ledger = () => {
    vi.spyOn(businessApi, 'totals').mockResolvedValue({ start: '2026-11', through: '2026-12' } as unknown as Totals)
    vi.spyOn(businessApi, 'overview').mockResolvedValue({ months: [
      { month: '2026-11', brands: [{ brandId: 7, sales: 100, orders: 2 }] },
      { month: '2026-12', brands: [{ brandId: 7, sales: 50, orders: 1 }] },
    ] } as unknown as Overview)
  }
  const open = async () => {
    await (await row('Acme')).findByText('€ 150,00')
    fireEvent.click(screen.getByRole('button', { name: 'Acme' }))
  }
  const stat = async (label: string) => within((await screen.findByText(label, { selector: 'span' })).parentElement!.parentElement!)

  it('has the turnover of the list and the paid orders of the ledger, and says that sold items are missing', async () => {
    ledger()
    vi.spyOn(adminApi.orders, 'getAll').mockResolvedValue([])
    render(<Brands />)
    await open()
    expect((await stat('Gesamtumsatz')).getByText('€ 150,00')).toBeTruthy()
    expect((await stat('Bestellungen')).getByText('3')).toBeTruthy()
    expect((await stat('Bestellungen')).getByText('Ø € 50,00 / Bestellung')).toBeTruthy()
    expect((await stat('Verkaufte Artikel')).getByText('nicht verfügbar')).toBeTruthy()
  })

  it('lists the orders of the brand with only its own items', async () => {
    ledger()
    vi.spyOn(adminApi.products, 'getAll').mockResolvedValue([
      { id: 1, name: 'Jacke', brandName: 'Acme', status: 'ACTIVE', variants: [{ sku: 'AAA' }] },
    ] as unknown as AdminApiProduct[])
    vi.spyOn(adminApi.orders, 'getAll').mockResolvedValue([
      { id: 1, orderNumber: 'EN-1', status: 'PAID', createdAt: '2026-12-01T10:00:00', items: [
        { id: 1, productName: 'Jacke', variantSku: 'AAA', quantity: 2, lineTotal: 80 },
        { id: 2, productName: 'Fremde Hose', variantSku: 'BBB', quantity: 1, lineTotal: 30 },
      ] },
      { id: 2, orderNumber: 'EN-2', status: 'PAID', createdAt: '2026-12-01T10:00:00', items: [
        { id: 3, productName: 'Fremde Hose', variantSku: 'BBB', quantity: 1, lineTotal: 30 },
      ] },
    ] as unknown as ApiOrder[])
    render(<Brands />)
    await open()
    const line = within((await screen.findByText('EN-1')).closest('tr')!)
    expect(line.getByText('Jacke ×2')).toBeTruthy()
    expect(line.getByText('€ 80,00')).toBeTruthy()
    expect(screen.queryByText(/Fremde Hose/)).toBeNull()
    expect(screen.queryByText('EN-2')).toBeNull()
  })

  it('shows no 0 for an order of the brand whose items cannot be matched', async () => {
    ledger()
    vi.spyOn(adminApi.orders, 'getAll').mockResolvedValue([
      { id: 1, orderNumber: 'EN-1', status: 'PAID', createdAt: '2026-12-01T10:00:00', shippingSnapshots: [{ brandId: 7, amount: 5 }],
        items: [{ id: 1, productName: 'Jacke', variantSku: 'AAA', quantity: 2, lineTotal: 80 }] },
    ] as unknown as ApiOrder[])
    render(<Brands />)
    await open()
    const line = within((await screen.findByText('EN-1')).closest('tr')!)
    expect(line.getAllByText('nicht verfügbar')).toHaveLength(2)
    expect(line.queryByText(/€|0 Artikel/)).toBeNull()
  })

  it('says that only the newest orders were searched when the page was full', async () => {
    ledger()
    vi.spyOn(adminApi.orders, 'getAll').mockResolvedValue(Array.from({ length: 100 }, (_, id) =>
      ({ id, status: 'PAID', createdAt: '2026-12-01T10:00:00', items: [] })) as unknown as ApiOrder[])
    render(<Brands />)
    await open()
    expect(await screen.findByText('Keine Bestellung unter den neuesten 100.')).toBeTruthy()
  })

  it('does not claim that there are no orders or payouts when they could not be loaded', async () => {
    ledger()
    vi.spyOn(adminApi.orders, 'getAll').mockRejectedValue(new Error('500'))
    vi.spyOn(adminApi.payouts, 'getAll').mockRejectedValue(new Error('500'))
    render(<Brands />)
    await open()
    expect(await screen.findByText('Bestellungen konnten nicht geladen werden.')).toBeTruthy()
    expect(screen.getByText('Auszahlungen konnten nicht geladen werden.')).toBeTruthy()
    expect((await stat('Ausstehend')).getByText('nicht verfügbar')).toBeTruthy()
  })
})
