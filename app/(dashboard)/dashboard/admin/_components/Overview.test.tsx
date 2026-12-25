import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react'
import Overview from './Overview'
import { adminApi } from '@/lib/api'
import { businessApi } from '@/lib/api/modules/businessApi'
import { berlinMonth, lastMonths, type Overview as BusinessOverview, type Totals } from '@/lib/business'
import type { AdminBrand, AdminCustomer, ApiOrder } from '@/types/api'

const thisMonth = berlinMonth()
const previousMonth = lastMonths(thisMonth, 2).from
const month = (m: string, commission: number, brands: object[] = []) => ({ month: m, commission, sales: commission * 10, brands })
const now = new Date().toISOString()
const order = (id: string, status: string, total: number) => ({ id, status, total, createdAt: now, items: [] }) as unknown as ApiOrder

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.spyOn(businessApi, 'listExcluded').mockResolvedValue([])
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

function show(brands: AdminBrand[] = []) {
  const onNavigate = vi.fn()
  render(<Overview orders={[order('1', 'PAID', 100), order('2', 'PENDING', 900), order('3', 'CANCELLED', 700)]}
    brands={brands} products={[]} customers={[]} alerts={0} onNavigate={onNavigate} />)
  return onNavigate
}
const cell = (label: string | RegExp) => screen.getByText(label).parentElement!

describe('commission of Enunas', () => {
  it('shows this month, the previous month and the total from the backend, and leads to the details', async () => {
    vi.spyOn(businessApi, 'overview').mockResolvedValue({ months: [month(previousMonth, 80), month(thisMonth, 120.5)] } as unknown as BusinessOverview)
    vi.spyOn(businessApi, 'totals').mockResolvedValue({ commission: 1234.5, sales: 9999, start: '2026-10', through: thisMonth } as unknown as Totals)
    const onNavigate = show()
    expect(await screen.findByText('€ 120,50')).toBeTruthy()
    expect(screen.getByText(/Vormonat: € 80,00/)).toBeTruthy()
    expect(within(cell('Provision (netto) gesamt')).getByText('€ 1.234,50')).toBeTruthy()
    expect(within(cell('Gesamtumsatz')).getByText('€ 9.999,00')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Geschäftszahlen/ }))
    expect(onNavigate).toHaveBeenCalledWith('business')
  })

  it('says "nicht verfügbar" when the request fails, never 0,00 €', async () => {
    vi.spyOn(businessApi, 'overview').mockRejectedValue(new Error('500'))
    vi.spyOn(businessApi, 'totals').mockRejectedValue(new Error('500'))
    show()
    expect((await screen.findAllByText('nicht verfügbar')).length).toBeGreaterThanOrEqual(3)
    expect(within(cell('Provision (netto) gesamt')).queryByText(/€/)).toBeNull()
  })
})

describe('sales figures', () => {
  it('are based on the newest orders, the backend sends the oldest first by default', async () => {
    const fetchMock = vi.fn(async () => new Response('[]'))
    vi.stubGlobal('fetch', fetchMock)
    await adminApi.orders.getAll()
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/admin/orders?page=0&size=100&sort=createdAt,desc'), expect.anything())
  })

  it('count only orders that were really paid', () => {
    vi.spyOn(businessApi, 'overview').mockReturnValue(new Promise(() => {}))
    vi.spyOn(businessApi, 'totals').mockReturnValue(new Promise(() => {}))
    show()
    expect(within(cell('Heute')).getByText('€ 100,00')).toBeTruthy()
    expect(within(cell('Heute')).getByText('1 Bestellung')).toBeTruthy()
  })

  it('of today are not available when the orders could not be loaded, never 0,00 €', () => {
    vi.spyOn(businessApi, 'overview').mockReturnValue(new Promise(() => {}))
    vi.spyOn(businessApi, 'totals').mockReturnValue(new Promise(() => {}))
    render(<Overview orders={null} brands={[]} products={[]} customers={[]} alerts={0} onNavigate={vi.fn()} />)
    expect(within(cell('Heute')).getByText('nicht verfügbar')).toBeTruthy()
    expect(within(cell('Heute')).queryByText(/€|Bestellung/)).toBeNull()
  })

  it('leave the open returns and the order bars without a number when the orders could not be loaded, never 0', () => {
    vi.spyOn(businessApi, 'overview').mockReturnValue(new Promise(() => {}))
    vi.spyOn(businessApi, 'totals').mockReturnValue(new Promise(() => {}))
    render(<Overview orders={null} brands={[]} products={[]} customers={[{ status: 'ACTIVE' } as unknown as AdminCustomer]} alerts={0} onNavigate={vi.fn()} />)
    expect(screen.getByRole('button', { name: /Rückgabeanfragen offen/ }).textContent).toBe('nicht verfügbarRückgabeanfragen offen')
    const bar = (label: string) => screen.getByText(label).parentElement!.parentElement!.textContent
    expect(bar('Gelieferte Bestellungen')).toBe('Gelieferte Bestellungennicht verfügbar')
    expect(bar('Bestellungen der letzten 30 Tage')).toBe('Bestellungen der letzten 30 Tagenicht verfügbar, 1 aktive Kunden')
  })

  it('are 0 when there are no orders', () => {
    vi.spyOn(businessApi, 'overview').mockReturnValue(new Promise(() => {}))
    vi.spyOn(businessApi, 'totals').mockReturnValue(new Promise(() => {}))
    render(<Overview orders={[]} brands={[]} products={[]} customers={[]} alerts={0} onNavigate={vi.fn()} />)
    expect(screen.getByRole('button', { name: /Rückgabeanfragen offen/ }).textContent).toBe('0Rückgabeanfragen offen')
    expect(screen.getByText('0 von 0, 0 noch offen')).toBeTruthy()
  })

  it('takes the sales per brand from the backend', async () => {
    vi.spyOn(businessApi, 'overview').mockResolvedValue({ months: [month(thisMonth, 1, [{ brandId: 7, brandName: 'Acme', sales: 321 }])] } as unknown as BusinessOverview)
    vi.spyOn(businessApi, 'totals').mockRejectedValue(new Error('500'))
    show([{ id: '7', brandName: 'Acme', status: 'ACTIVE' } as AdminBrand])
    expect(await screen.findByText('€ 321,00')).toBeTruthy()
  })
})

describe('new brands', () => {
  it('count as waiting for approval and are not called blocked', () => {
    vi.spyOn(businessApi, 'overview').mockReturnValue(new Promise(() => {}))
    vi.spyOn(businessApi, 'totals').mockReturnValue(new Promise(() => {}))
    show([
      { id: '1', brandName: 'Neu', status: 'PENDING_REVIEW', createdAt: now } as AdminBrand,
      { id: '2', brandName: 'Aus', status: 'SUSPENDED', createdAt: now } as AdminBrand,
    ])
    expect(screen.getByRole('button', { name: /Marken warten auf Freigabe/ }).textContent).toContain('1')
    expect(screen.getByText('Marke beantragt').parentElement!.textContent).toContain('Neu')
    expect(screen.getByText('Marke gesperrt').parentElement!.textContent).toContain('Aus')
  })
})

describe('the current year', () => {
  it('shows sales and commission since 1 January, and leaves 7 and 30 days to Analytics', async () => {
    const year = thisMonth.slice(0, 4)
    vi.spyOn(businessApi, 'overview').mockResolvedValue({ months: [month(`${Number(year) - 1}-12`, 999), month(`${year}-01`, 40), month(thisMonth, 2.5)] } as unknown as BusinessOverview)
    vi.spyOn(businessApi, 'totals').mockRejectedValue(new Error('500'))
    show()
    expect(await screen.findByText('€ 425,00')).toBeTruthy()
    expect(within(cell(`Umsatz ${year}`)).getByText('€ 425,00')).toBeTruthy()
    expect(within(cell(`Provision (netto) ${year}`)).getByText('€ 42,50')).toBeTruthy()
    expect(screen.queryByText('7 Tage')).toBeNull()
    expect(screen.queryByText('30 Tage')).toBeNull()
  })
})

describe('lists that could not be loaded', () => {
  beforeEach(() => {
    vi.spyOn(businessApi, 'overview').mockReturnValue(new Promise(() => {}))
    vi.spyOn(businessApi, 'totals').mockReturnValue(new Promise(() => {}))
  })
  const task = (label: string) => screen.getByRole('button', { name: new RegExp(label) }).textContent
  const bar = (label: string) => screen.getByText(label).parentElement!.parentElement!.textContent

  it('have no number in the tasks and bars and are not called empty, never 0', () => {
    render(<Overview orders={[]} brands={null} products={null} customers={null} alerts={null} onNavigate={vi.fn()} />)
    expect(task('Marken warten auf Freigabe')).toBe('nicht verfügbarMarken warten auf Freigabe')
    expect(task('Produkte warten auf Freigabe')).toBe('nicht verfügbarProdukte warten auf Freigabe')
    expect(task('Zahlungswarnungen offen')).toBe('nicht verfügbarZahlungswarnungen offen')
    expect(bar('Aktive Marken')).toBe('Aktive Markennicht verfügbar')
    expect(bar('Freigegebene Produkte')).toBe('Freigegebene Produktenicht verfügbar')
    expect(bar('Bestellungen der letzten 30 Tage')).toBe('Bestellungen der letzten 30 Tage0%0 von 0, aktive Kunden nicht verfügbar')
    expect(screen.getByText('Marken konnten nicht geladen werden.')).toBeTruthy()
    expect(screen.queryByText('Keine Marken vorhanden.')).toBeNull()
    expect(screen.getByText('Nicht geladen: Marken, Produkte.')).toBeTruthy()
    expect(screen.queryByText('Keine Aktivität vorhanden.')).toBeNull()
  })

  it('are named when the search finds nothing', () => {
    render(<Overview orders={null} brands={[]} products={[]} customers={null} alerts={0} onNavigate={vi.fn()} />)
    const search = screen.getByPlaceholderText(/durchsuchen/)
    fireEvent.focus(search)
    fireEvent.change(search, { target: { value: 'mia' } })
    expect(screen.getByText('Nicht durchsucht, weil nicht geladen: Bestellungen, Kunden.')).toBeTruthy()
  })
})

it.each([
  ['a full page with 2 returns', 100, 2, 'mind. 2'],
  ['a full page without returns', 100, 0, 'nicht verfügbar'],
  ['all orders', 99, 0, '0'],
  ['all orders, 3 with a return', 99, 3, '3'],
])('counts the open returns only as far as the orders are loaded: %s', (_, loaded, open, shown) => {
  vi.spyOn(businessApi, 'overview').mockReturnValue(new Promise(() => {}))
  vi.spyOn(businessApi, 'totals').mockReturnValue(new Promise(() => {}))
  const orders = Array.from({ length: loaded }, (_, i) => order(String(i), i < open ? 'RETURN_REQUESTED' : 'PAID', 10))
  render(<Overview orders={orders} brands={[]} products={[]} customers={[]} alerts={0} onNavigate={vi.fn()} />)
  expect(screen.getByRole('button', { name: /Rückgabeanfragen offen/ }).textContent).toBe(`${shown}Rückgabeanfragen offen`)
})

it('takes the number of open returns from the backend when it is known', () => {
  vi.spyOn(businessApi, 'overview').mockReturnValue(new Promise(() => {}))
  vi.spyOn(businessApi, 'totals').mockReturnValue(new Promise(() => {}))
  render(<Overview orders={[]} returnRequests={3} brands={[]} products={[]} customers={[]} alerts={0} onNavigate={vi.fn()} />)
  expect(screen.getByRole('button', { name: /Rückgabeanfragen offen/ }).textContent).toBe('3Rückgabeanfragen offen')
})
