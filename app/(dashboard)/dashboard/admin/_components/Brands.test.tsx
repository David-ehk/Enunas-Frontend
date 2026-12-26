import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import Brands from './Brands'
import { adminApi, FetchError } from '@/lib/api'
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
    render(<Brands orders={[]} />)
    expect(await (await row('Acme')).findByText('€ 120,30')).toBeTruthy()
    expect((await row('Leer')).getByText('€ 0,00')).toBeTruthy()
    expect(overview).toHaveBeenCalledWith('2026-10', '2026-12')
  })

  it('is not available when the ledger could not be loaded, never 0', async () => {
    vi.spyOn(businessApi, 'totals').mockRejectedValue(new Error('500'))
    render(<Brands orders={[]} />)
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

  it('has the turnover of the list and the paid orders of the ledger', async () => {
    ledger()
    render(<Brands orders={[]} />)
    await open()
    expect((await stat('Gesamtumsatz')).getByText('€ 150,00')).toBeTruthy()
    expect((await stat('Bestellungen')).getByText('3')).toBeTruthy()
    expect((await stat('Verkaufte Artikel')).getByText('0')).toBeTruthy()
  })

  it('gives no average when one of two orders was cancelled, and says that it still counts', async () => {
    vi.spyOn(businessApi, 'totals').mockResolvedValue({ start: '2026-12', through: '2026-12' } as unknown as Totals)
    vi.spyOn(businessApi, 'overview').mockResolvedValue({ months: [
      { month: '2026-12', brands: [{ brandId: 7, sales: 100, orders: 2 }] },
    ] } as unknown as Overview)
    render(<Brands orders={[]} />)
    await (await row('Acme')).findByText('€ 100,00')
    fireEvent.click(screen.getByRole('button', { name: 'Acme' }))
    const orders = await stat('Bestellungen')
    expect(orders.getByText('2')).toBeTruthy()
    expect(orders.getByText('Bezahlt, auch später stornierte')).toBeTruthy()
    expect(screen.queryByText(/Ø .*Bestellung/)).toBeNull()
  })

  const jacket = { id: 1, name: 'Jacke', brandName: 'Acme', status: 'ACTIVE', variants: [{ sku: 'AAA' }] }
  const paidOrder = (id: number, items: object[]) =>
    ({ id, orderNumber: `EN-${id}`, status: 'PAID', createdAt: '2026-12-01T10:00:00', shippingSnapshots: [{ brandId: 7, amount: 5 }], items }) as unknown as ApiOrder
  const jacketLine = { id: 1, productName: 'Jacke', variantSku: 'AAA', quantity: 2, lineTotal: 80 }
  const product = async () => within((await screen.findByText('Jacke', { selector: 'span.font-medium' })).closest('tr')!)

  it('shows what was sold per product and in total, without cancelled items', async () => {
    ledger()
    vi.spyOn(adminApi.products, 'getAll').mockResolvedValue([jacket] as unknown as AdminApiProduct[])
    render(<Brands orders={[paidOrder(1, [jacketLine]), paidOrder(2, [jacketLine, { ...jacketLine, id: 2, quantity: 1, lineTotal: 40, cancellationState: 'CANCELLED' }])]} />)
    await open()
    expect((await product()).getByText('4')).toBeTruthy()
    expect((await product()).getByText('€ 160,00')).toBeTruthy()
    expect((await stat('Verkaufte Artikel')).getByText('4')).toBeTruthy()
    expect(within((await screen.findByText('EN-1')).closest('tr')!).queryByText('Storniert')).toBeNull()
    expect(within(screen.getByText('EN-2').closest('tr')!).getByText('Storniert')).toBeTruthy()
  })

  it.each([
    ['the orders could not be loaded', null],
    ['there may be more orders than the loaded ones', Array.from({ length: 100 }, (_, i) => paidOrder(i, [jacketLine]))],
  ])('gives no product figures when %s', async (_, orders) => {
    ledger()
    vi.spyOn(adminApi.products, 'getAll').mockResolvedValue([jacket] as unknown as AdminApiProduct[])
    render(<Brands orders={orders} />)
    await open()
    expect((await product()).getAllByText('nicht verfügbar')).toHaveLength(2)
    expect((await stat('Verkaufte Artikel')).getByText('nicht verfügbar')).toBeTruthy()
    expect(screen.queryAllByText(/Nur die neuesten 100 Bestellungen/)).toHaveLength(orders ? 1 : 0)
  })

  it('lists the orders of the brand with only its own items', async () => {
    ledger()
    vi.spyOn(adminApi.products, 'getAll').mockResolvedValue([
      { id: 1, name: 'Jacke', brandName: 'Acme', status: 'ACTIVE', variants: [{ sku: 'AAA' }] },
    ] as unknown as AdminApiProduct[])
    const orders = [
      { id: 1, orderNumber: 'EN-1', status: 'PAID', createdAt: '2026-12-01T10:00:00', items: [
        { id: 1, productName: 'Jacke', variantSku: 'AAA', quantity: 2, lineTotal: 80 },
        { id: 2, productName: 'Fremde Hose', variantSku: 'BBB', quantity: 1, lineTotal: 30 },
      ] },
      { id: 2, orderNumber: 'EN-2', status: 'PAID', createdAt: '2026-12-01T10:00:00', items: [
        { id: 3, productName: 'Fremde Hose', variantSku: 'BBB', quantity: 1, lineTotal: 30 },
      ] },
    ] as unknown as ApiOrder[]
    render(<Brands orders={orders} />)
    await open()
    const line = within((await screen.findByText('EN-1')).closest('tr')!)
    expect(line.getByText('Jacke ×2')).toBeTruthy()
    expect(line.getByText('€ 80,00')).toBeTruthy()
    expect(screen.queryByText(/Fremde Hose/)).toBeNull()
    expect(screen.queryByText('EN-2')).toBeNull()
  })

  it('shows no 0 for an order of the brand whose items cannot be matched', async () => {
    ledger()
    render(<Brands orders={[paidOrder(1, [jacketLine])]} />)
    await open()
    const line = within((await screen.findByText('EN-1')).closest('tr')!)
    expect(line.getAllByText('nicht verfügbar')).toHaveLength(2)
    expect(line.queryByText(/€|0 Artikel/)).toBeNull()
    expect((await stat('Verkaufte Artikel')).getByText('nicht verfügbar')).toBeTruthy()
  })

  it('says that only the newest orders were searched when the page was full', async () => {
    ledger()
    render(<Brands orders={Array.from({ length: 100 }, (_, id) =>
      ({ id, status: 'PAID', createdAt: '2026-12-01T10:00:00', items: [] })) as unknown as ApiOrder[]} />)
    await open()
    expect(await screen.findByText('Keine Bestellung unter den neuesten 100.')).toBeTruthy()
  })

  it('does not claim that there are no orders or payouts when they could not be loaded', async () => {
    ledger()
    vi.spyOn(adminApi.payouts, 'getAll').mockRejectedValue(new Error('500'))
    render(<Brands orders={null} />)
    await open()
    expect(await screen.findByText('Bestellungen konnten nicht geladen werden.')).toBeTruthy()
    expect(screen.getByText('Auszahlungen konnten nicht geladen werden.')).toBeTruthy()
    expect((await stat('Ausstehend')).getByText('nicht verfügbar')).toBeTruthy()
  })
})

describe('payouts of this month', () => {
  const payoutsMtd = () => within(screen.getByText('Payouts MTD').parentElement!)
  beforeEach(() => { vi.spyOn(businessApi, 'totals').mockRejectedValue(new Error('500')) })

  it('are not available when the payouts could not be loaded', async () => {
    vi.spyOn(adminApi.payouts, 'getAll').mockRejectedValue(new Error('500'))
    render(<Brands orders={[]} />)
    expect(payoutsMtd().getByText('…')).toBeTruthy()
    await row('Acme')
    expect(payoutsMtd().getByText('nicht verfügbar')).toBeTruthy()
    expect(payoutsMtd().queryByText('€ 0,00')).toBeNull()
  })

  it('are 0 when there are none', async () => {
    render(<Brands orders={[]} />)
    await row('Acme')
    expect(payoutsMtd().getByText('€ 0,00')).toBeTruthy()
  })
})

describe('the lists of the finance panel', () => {
  const heading = async (title: string) => (await screen.findByRole('heading', { name: new RegExp(`^${title}`) })).textContent
  const openPanel = async (orders: ApiOrder[] | null) => {
    vi.spyOn(businessApi, 'totals').mockRejectedValue(new Error('500'))
    render(<Brands orders={orders} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Acme' }))
  }

  it('have no number when they could not be loaded', async () => {
    vi.spyOn(adminApi.payouts, 'getAll').mockRejectedValue(new Error('500'))
    await openPanel(null)
    expect(await heading('Bestellverlauf')).toBe('Bestellverlauf')
    expect(await heading('Auszahlungen')).toBe('Auszahlungen')
  })

  it('have the number 0 when they are empty', async () => {
    await openPanel([])
    expect(await heading('Bestellverlauf')).toBe('Bestellverlauf0')
    expect(await heading('Auszahlungen')).toBe('Auszahlungen0')
  })

  it('name a sold product that no longer exists as a reason for missing sales', async () => {
    await openPanel([{ id: 1, status: 'PAID', createdAt: '2026-12-01T10:00:00', items: [{ id: 1, variantSku: 'GONE', quantity: 1, lineTotal: 10 }] }] as unknown as ApiOrder[])
    expect(await screen.findByText('Verkauft und Umsatz sind nicht verfügbar, weil nicht alle Bestellungen geladen sind oder sich nicht alle verkauften Artikel zuordnen lassen.')).toBeTruthy()
  })
})

describe('brands or products that could not be loaded', () => {
  const figure = (label: string) => screen.getByText(label, { selector: 'p' }).parentElement!.textContent
  beforeEach(() => { vi.spyOn(businessApi, 'totals').mockRejectedValue(new Error('500')) })

  it('are not shown as "no brands" or 0', async () => {
    vi.spyOn(adminApi.brands, 'getAll').mockRejectedValue(new Error('500'))
    render(<Brands orders={[]} />)
    expect(await screen.findByText('Marken konnten nicht geladen werden.')).toBeTruthy()
    expect(screen.queryByText('Keine Marken gefunden.')).toBeNull()
    expect(figure('Ausstehend')).toBe('Ausstehendnicht verfügbarBenötigen Genehmigung')
    expect(figure('Aktive Marken')).toBe('Aktive Markennicht verfügbarGenehmigt')
    expect(figure('Ø Produkte / Marke')).toBe('Ø Produkte / Markenicht verfügbar0 Produkte gesamt')
    expect(screen.getByRole('button', { name: 'Gesperrt' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /\(0\)/ })).toBeNull()
  })

  it('are not shown as a brand without products', async () => {
    vi.spyOn(adminApi.products, 'getAll').mockRejectedValue(new Error('500'))
    render(<Brands orders={[]} />)
    const cells = (await screen.findByRole('button', { name: 'Acme' })).closest('tr')!.querySelectorAll('td')
    expect(cells[3].textContent).toBe('nicht verfügbar')
    expect(figure('Ø Produkte / Marke')).toBe('Ø Produkte / Markenicht verfügbar')
    fireEvent.click(cells[6].querySelectorAll('button')[2])
    expect(screen.getByText('Produkte konnten nicht geladen werden.')).toBeTruthy()
    expect(screen.queryByText('Keine Produkte')).toBeNull()
    expect(screen.queryByText('0 Produkte')).toBeNull()
  })

  it('are not shown as 0 in the finance panel', async () => {
    vi.spyOn(adminApi.products, 'getAll').mockRejectedValue(new Error('500'))
    render(<Brands orders={[]} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Acme' }))
    expect(screen.getByText('Produkte konnten nicht geladen werden.')).toBeTruthy()
    expect(screen.queryByText(/0 Produkte im Katalog|Keine Produkte vorhanden|Noch keine Bestellungen/)).toBeNull()
    expect(screen.getByRole('heading', { name: /^Produkte/ }).textContent).toBe('Produkte')
    expect(screen.getByRole('heading', { name: /^Bestellverlauf/ }).textContent).toBe('Bestellverlauf')
  })
})

it('says in the order history that orders may be missing when the products could not be loaded', async () => {
  const mayMiss = /Ohne die Produkte lassen sich nicht alle Bestellungen zuordnen\./
  const orders = [{ id: 1, orderNumber: 'EN-1', status: 'PAID', createdAt: '2026-12-01T10:00:00', shippingSnapshots: [{ brandId: 7, amount: 4.9 }], items: [] }] as unknown as ApiOrder[]
  const openPanel = async () => {
    render(<Brands orders={orders} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Acme' }))
    expect(screen.getByText('EN-1')).toBeTruthy()
  }
  vi.spyOn(businessApi, 'totals').mockRejectedValue(new Error('500'))
  await openPanel()
  expect(screen.queryByText(mayMiss)).toBeNull()
  cleanup()

  vi.spyOn(adminApi.products, 'getAll').mockRejectedValue(new Error('500'))
  await openPanel()
  expect(screen.getByText(mayMiss)).toBeTruthy()
})

it('asks before it blocks a brand', async () => {
  vi.spyOn(businessApi, 'totals').mockRejectedValue(new Error('500'))
  const suspend = vi.spyOn(adminApi.brands, 'suspend').mockResolvedValue(undefined as never)
  render(<Brands orders={[]} />)
  fireEvent.click((await row('Acme')).getByRole('button', { name: 'Sperren' }))
  expect(screen.getByText(/Produkte der Marke sind danach nicht mehr im Shop/)).toBeTruthy()
  expect(suspend).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Marke sperren' }))
  expect(await (await row('Acme')).findByRole('button', { name: 'Entsperren' })).toBeTruthy()
  expect(suspend.mock.calls).toEqual([[7]])
  expect(screen.queryByRole('button', { name: 'Marke sperren' })).toBeNull()
})

it('says before a brand is blocked that payouts already created stay open', async () => {
  vi.spyOn(businessApi, 'totals').mockRejectedValue(new Error('500'))
  render(<Brands orders={[]} />)
  fireEvent.click((await row('Acme')).getByRole('button', { name: 'Sperren' }))
  expect(screen.getByText(/keine neuen Auszahlungen für sie erzeugt\. Schon erzeugte Auszahlungen bleiben offen: bitte im Tab „Auszahlungen“ prüfen\./)).toBeTruthy()
})

it('keeps the question open with the error when the brand could not be blocked', async () => {
  vi.spyOn(businessApi, 'totals').mockRejectedValue(new Error('500'))
  vi.spyOn(adminApi.brands, 'suspend').mockRejectedValue(new FetchError(500, 'Serverfehler.'))
  render(<Brands orders={[]} />)
  const ask = async () => fireEvent.click((await row('Acme')).getByRole('button', { name: 'Sperren' }))
  await ask()
  fireEvent.click(screen.getByRole('button', { name: 'Marke sperren' }))
  // Above the table and in the dialog.
  expect(await screen.findAllByText('Sperren fehlgeschlagen: Serverfehler. (500)')).toHaveLength(2)
  expect(screen.getByRole('button', { name: 'Marke sperren' })).toBeTruthy()
  // The next question does not start with the old error.
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))
  await ask()
  expect(screen.queryByText(/Sperren fehlgeschlagen/)).toBeNull()
})

describe('a brand that waits for approval', () => {
  beforeEach(() => {
    vi.spyOn(businessApi, 'totals').mockRejectedValue(new Error('500'))
    vi.spyOn(adminApi.brands, 'getAll').mockResolvedValue([{ id: 9, brandName: 'Neu', status: 'PENDING_REVIEW' }] as unknown as AdminBrand[])
  })

  it('is rejected only after a question, and can still be approved later', async () => {
    const reject = vi.spyOn(adminApi.brands, 'reject').mockResolvedValue(undefined as never)
    const approve = vi.spyOn(adminApi.brands, 'approve').mockResolvedValue(undefined as never)
    render(<Brands orders={[]} />)
    fireEvent.click((await row('Neu')).getByRole('button', { name: 'Ablehnen' }))
    expect(screen.getByText(/bekommt darüber keine E-Mail/)).toBeTruthy()
    expect(reject).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Marke ablehnen' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Marke ablehnen' })).toBeNull())
    expect((await row('Neu')).queryByRole('button', { name: 'Ablehnen' })).toBeNull()
    fireEvent.click((await row('Neu')).getByRole('button', { name: 'Genehmigen' }))
    expect(await (await row('Neu')).findByRole('button', { name: 'Sperren' })).toBeTruthy()
    expect(reject.mock.calls).toEqual([[9]])
    expect(approve.mock.calls).toEqual([[9]])
  })

  it('stays in the question with the error when it could not be rejected', async () => {
    vi.spyOn(adminApi.brands, 'reject').mockRejectedValue(new FetchError(500, 'Serverfehler.'))
    render(<Brands orders={[]} />)
    fireEvent.click((await row('Neu')).getByRole('button', { name: 'Ablehnen' }))
    fireEvent.click(screen.getByRole('button', { name: 'Marke ablehnen' }))
    expect(await screen.findAllByText('Ablehnen fehlgeschlagen: Serverfehler. (500)')).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Marke ablehnen' })).toBeTruthy()
  })
})

it('does not claim that a brand has no bank details, the backend never sends them', async () => {
  vi.spyOn(businessApi, 'totals').mockRejectedValue(new Error('500'))
  render(<Brands orders={[]} />)
  fireEvent.click((await row('Acme')).getByRole('button', { name: '§22f-Export' }))
  expect(await screen.findByText(/Gespeicherte Bankdaten werden hier nicht angezeigt/)).toBeTruthy()
  expect(screen.queryByText(/Kein Auszahlungsprofil/)).toBeNull()
})
