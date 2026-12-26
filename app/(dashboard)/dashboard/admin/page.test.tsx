import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import AdminPage from './page'
import { adminApi, brandApi, settlementApi } from '@/lib/api'
import { businessApi } from '@/lib/api/modules/businessApi'
import { paymentAlertsApi } from '@/lib/api/modules/paymentAlertsApi'
import type { PaymentAlert } from '@/lib/api/modules/paymentAlertsApi'
import type { Overview, Totals } from '@/lib/business'
import type { AdminApiProduct, AdminBrand, AdminCustomer, AdminPayout, ApiOrder } from '@/types/api'

const router = { replace: vi.fn() }
const auth = { user: { role: 'ADMIN', email: 'a@b.de' }, logout: vi.fn(), isLoading: false }
vi.mock('next/navigation', () => ({ useRouter: () => router }))
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('./_components/Overview', () => ({ default: () => <p>Übersicht der Plattform</p> }))
// The tab only stands for "the admin was here": it changes orders in the backend, not in the page.
vi.mock('./_components/Orders', () => ({ default: () => <p>Alle Bestellungen</p> }))

const jacket = { id: 1, productName: 'Jacke', variantSku: 'AAA', quantity: 1, lineTotal: 50 }
const trousers = { id: 2, productName: 'Hose', variantSku: 'BBB', quantity: 1, lineTotal: 30 }
const order = (trousersState: string) => ({
  id: 5, orderNumber: 'EN-5', buyerId: 7, status: 'PAID', total: 84.9, subtotal: 80, createdAt: '2026-12-20T10:00:00',
  shippingSnapshots: [{ brandId: 7, amount: 4.9 }], items: [jacket, { ...trousers, cancellationState: trousersState }],
}) as unknown as ApiOrder
const before = [order('ACTIVE')]
const afterCancel = [order('CANCELLED')]

const ordersRequest = () => vi.spyOn(adminApi.orders, 'getAll')

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn())
  vi.spyOn(adminApi.brands, 'getAll').mockResolvedValue([{ id: 7, brandName: 'Acme', status: 'ACTIVE' }] as unknown as AdminBrand[])
  vi.spyOn(adminApi.products, 'getAll').mockResolvedValue([
    { id: 1, name: 'Jacke', brandName: 'Acme', status: 'ACTIVE', variants: [{ sku: 'AAA' }] },
    { id: 2, name: 'Hose', brandName: 'Acme', status: 'ACTIVE', variants: [{ sku: 'BBB' }] },
  ] as unknown as AdminApiProduct[])
  vi.spyOn(adminApi.customers, 'getAll').mockResolvedValue([
    { id: 1, userId: 7, firstName: 'Mia', lastName: 'Muster', email: 'mia@example.com', totalOrders: 1 },
  ] as unknown as AdminCustomer[])
  vi.spyOn(adminApi.payouts, 'getAll').mockResolvedValue([])
  vi.spyOn(adminApi.orders, 'countByStatus').mockRejectedValue(new Error('500'))
  vi.spyOn(paymentAlertsApi, 'list').mockResolvedValue([])
  vi.spyOn(businessApi, 'totals').mockResolvedValue({ start: '2026-12', through: '2026-12' } as unknown as Totals)
  vi.spyOn(businessApi, 'overview').mockResolvedValue({ months: [] } as unknown as Overview)
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

const openTab = (label: string) => fireEvent.click(screen.getAllByRole('button', { name: new RegExp(`^${label}`) })[0])
const customerRow = async () => within((await screen.findByText('Mia Muster')).closest('tr')!)
const soldItems = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Acme' }))
  return within((await screen.findByText('Verkaufte Artikel', { selector: 'span' })).parentElement!.parentElement!)
}

describe('the orders behind the figures of the tabs', () => {
  it('are loaded again when "Kunden" or "Marken" opens, so an order cancelled in "Bestellungen" counts there', async () => {
    const request = ordersRequest().mockResolvedValue(before)
    render(<AdminPage />)
    await screen.findByText('Übersicht der Plattform')
    openTab('Kunden')
    expect((await customerRow()).getByText('€ 84,90')).toBeTruthy()

    openTab('Bestellungen')
    request.mockResolvedValue(afterCancel)
    openTab('Kunden')
    expect((await customerRow()).getByText('€ 54,90')).toBeTruthy()
    openTab('Marken')
    expect((await soldItems()).getByText('1')).toBeTruthy()
  })

  it.each(['Übersicht', 'Analytics', 'Kunden', 'Marken', 'Produkte'])('are asked for again when "%s" opens', async tab => {
    const request = ordersRequest().mockResolvedValue(before)
    render(<AdminPage />)
    await screen.findByText('Übersicht der Plattform')
    openTab('Bestellungen')
    expect(request).toHaveBeenCalledTimes(1)
    request.mockReturnValue(new Promise(() => {}))
    openTab(tab)
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('do not make a product look unsold in "Produkte" when loading them fails', async () => {
    vi.spyOn(brandApi.listings, 'list').mockResolvedValue([])
    ordersRequest().mockRejectedValue(new Error('500'))
    render(<AdminPage />)
    await screen.findByText('Übersicht der Plattform')
    openTab('Produkte')
    expect(within((await screen.findByText('Jacke')).closest('tr')!).getByText('nicht verfügbar')).toBeTruthy()
  })

  it('are never the old ones while the new ones load', async () => {
    const request = ordersRequest().mockResolvedValue(before)
    render(<AdminPage />)
    await screen.findByText('Übersicht der Plattform')
    request.mockReturnValue(new Promise(() => {}))
    openTab('Kunden')
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2))
    expect(screen.queryByText('€ 84,90')).toBeNull()
  })

  it('are not available when loading them again fails', async () => {
    const request = ordersRequest().mockResolvedValue(before)
    render(<AdminPage />)
    await screen.findByText('Übersicht der Plattform')
    request.mockRejectedValue(new Error('500'))
    openTab('Kunden')
    expect((await customerRow()).getByText('nicht verfügbar')).toBeTruthy()
  })

  it('stay the newest ones when an older request answers last', async () => {
    const request = ordersRequest().mockResolvedValue(before)
    render(<AdminPage />)
    await screen.findByText('Übersicht der Plattform')
    let answerOld: (orders: ApiOrder[]) => void = () => {}
    request.mockReturnValueOnce(new Promise(resolve => { answerOld = resolve }))
    openTab('Marken')
    request.mockResolvedValue(afterCancel)
    openTab('Kunden')
    expect((await customerRow()).getByText('€ 54,90')).toBeTruthy()
    answerOld(before)
    await new Promise(resolve => setTimeout(resolve, 20))
    expect((await customerRow()).getByText('€ 54,90')).toBeTruthy()
  })

  it('are not loaded again by a click on the open tab, which would clear its search', async () => {
    ordersRequest().mockResolvedValue(before)
    render(<AdminPage />)
    await screen.findByText('Übersicht der Plattform')
    openTab('Marken')
    const search = await screen.findByPlaceholderText('Marke oder E-Mail suchen…')
    fireEvent.change(search, { target: { value: 'Acm' } })
    openTab('Marken')
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(screen.getByDisplayValue('Acm')).toBeTruthy()
  })
})

describe('lists that could not be loaded', () => {
  const failed = 'Zahlungswarnungen konnten nicht geladen werden. Vor dem Genehmigen von Auszahlungen die Seite neu laden.'
  const menuEntry = (label: string) => screen.getAllByRole('button', { name: new RegExp(`^${label}`) })[0].textContent
  const open = async () => {
    render(<AdminPage />)
    await screen.findByText('Übersicht der Plattform')
  }
  beforeEach(() => { ordersRequest().mockResolvedValue(before) })

  it('are not shown as "no payment alerts" in the banner, the menu and the alerts tab', async () => {
    vi.spyOn(paymentAlertsApi, 'list').mockRejectedValue(new Error('500'))
    await open()
    expect(screen.getByText(failed)).toBeTruthy()
    expect(menuEntry('Zahlungswarnungen')).toBe('Zahlungswarnungen?nicht verfügbar')
    openTab('Zahlungswarnungen')
    expect(screen.getByText(failed)).toBeTruthy()
    expect(screen.queryByText('Keine offenen Zahlungswarnungen.')).toBeNull()
    expect(screen.getByRole('heading', { name: /^Offene Warnungen/ }).textContent).toBe('Offene Warnungen')
  })

  it('are asked for again when "Zahlungswarnungen" opens, because a blocked refund sends the admin there', async () => {
    const list = vi.spyOn(paymentAlertsApi, 'list').mockResolvedValue([])
    await open()
    list.mockResolvedValue([{
      id: 1, orderId: 5, orderNumber: 'EN-5', type: 'EXTERNAL_REFUND', providerReference: 're_1', amount: 20,
      detectedAt: '2026-12-26T02:00:00', resolvedAt: null, resolvedByAdminEmail: null, resolutionNote: null,
    }])
    openTab('Zahlungswarnungen')
    expect(await screen.findByText('re_1')).toBeTruthy()
  })

  it.each([
    ['unknown', () => Promise.reject(new Error('500')), 1],
    ['none', () => Promise.resolve([]), 0],
  ])('say beside "Genehmigen" whether the payment alerts are known (%s)', async (_, answer, warnings) => {
    vi.spyOn(paymentAlertsApi, 'list').mockImplementation(answer)
    vi.spyOn(settlementApi, 'getSettlements').mockResolvedValue([])
    vi.spyOn(settlementApi, 'getDashboard').mockResolvedValue({ totalPaid: 0, totalPending: 0 })
    vi.spyOn(adminApi.payouts, 'getAll').mockResolvedValue([
      { id: '3', brandPartnerId: 7, amount: 119, status: 'PENDING', createdAt: '2026-12-20T10:00:00' },
    ] as unknown as AdminPayout[])
    await open()
    openTab('Abrechnung')
    fireEvent.click(await screen.findByRole('button', { name: 'Auszahlungen' }))
    const approve = await screen.findByRole('button', { name: 'Genehmigen' })
    expect(within(approve.parentElement!).queryAllByText('Warnungen unbekannt')).toHaveLength(warnings)
    expect(screen.queryAllByText(failed)).toHaveLength(warnings)
  })

  it('are named in the banner without saying where the money is, because a failed refund never reached the customer', async () => {
    vi.spyOn(paymentAlertsApi, 'list').mockResolvedValue([{ id: 1, type: 'ITEM_REFUND_FAILED' }] as unknown as Awaited<ReturnType<typeof paymentAlertsApi.list>>)
    await open()
    expect(screen.getByRole('button', { name: /offene Zahlungswarnung/ }).textContent)
      .toBe('1 offene Zahlungswarnung — vor dem Genehmigen von Auszahlungen prüfen.')
  })

  it('are marked as unknown in the menu for brands, products and returns', async () => {
    vi.spyOn(adminApi.brands, 'getAll').mockRejectedValue(new Error('500'))
    vi.spyOn(adminApi.products, 'getAll').mockRejectedValue(new Error('500'))
    ordersRequest().mockRejectedValue(new Error('500'))
    await open()
    expect(menuEntry('Marken')).toBe('Marken?nicht verfügbar')
    expect(menuEntry('Produkte')).toBe('Produkte?nicht verfügbar')
    expect(menuEntry('Rückgaben')).toBe('Rückgaben?nicht verfügbar')
  })

  it('are not marked in the menu when they are loaded and empty', async () => {
    await open()
    for (const label of ['Marken', 'Produkte', 'Rückgaben', 'Zahlungswarnungen']) expect(menuEntry(label)).toBe(label)
  })
})

describe('loading the payment alerts again', () => {
  const RELOAD_FAILED = /Zahlungswarnungen konnten nicht aktualisiert werden/
  const alert = (id: number): PaymentAlert => ({
    id, orderId: 5, orderNumber: 'EN-5', type: 'EXTERNAL_REFUND', providerReference: `re_${id}`, amount: 20,
    detectedAt: '2026-12-26T02:00:00', resolvedAt: null, resolvedByAdminEmail: null, resolutionNote: null,
  })
  const pending = () => {
    let resolve: (alerts: PaymentAlert[]) => void = () => {}
    let reject: (error: Error) => void = () => {}
    const promise = new Promise<PaymentAlert[]>((res, rej) => { resolve = res; reject = rej })
    return { promise, resolve, reject }
  }
  const settle = () => act(async () => { await new Promise(done => setTimeout(done, 20)) })
  const open = async (first: PaymentAlert[]) => {
    ordersRequest().mockResolvedValue(before)
    const list = vi.spyOn(paymentAlertsApi, 'list').mockResolvedValue(first)
    render(<AdminPage />)
    await screen.findByText('Übersicht der Plattform')
    return list
  }
  const typeNote = (text: string) => {
    fireEvent.click(screen.getAllByRole('button', { name: 'Als erledigt markieren' })[0])
    fireEvent.change(screen.getByLabelText(/Was wurde getan/), { target: { value: text } })
  }

  it('keeps the list and a note being typed when it fails, and says so on every tab', async () => {
    const list = await open([alert(1)])
    const reload = pending()
    list.mockReturnValueOnce(reload.promise)
    openTab('Zahlungswarnungen')
    typeNote('Marke informiert')
    reload.reject(new Error('500'))
    expect(await screen.findByText(RELOAD_FAILED)).toBeTruthy()
    expect(screen.getByText('re_1')).toBeTruthy()
    expect(screen.getByDisplayValue('Marke informiert')).toBeTruthy()

    openTab('Bestellungen')
    expect(screen.getByText(RELOAD_FAILED)).toBeTruthy()
    openTab('Zahlungswarnungen')
    await waitFor(() => expect(screen.queryByText(RELOAD_FAILED)).toBeNull())
  })

  it('ignores an older answer that arrives after a newer one', async () => {
    const list = await open([])
    const older = pending()
    list.mockReturnValueOnce(older.promise)
    openTab('Zahlungswarnungen')
    openTab('Bestellungen')
    list.mockResolvedValue([alert(2)])
    openTab('Zahlungswarnungen')
    expect(await screen.findByText('re_2')).toBeTruthy()
    older.resolve([alert(1)])
    await settle()
    expect(screen.getByText('re_2')).toBeTruthy()
    expect(screen.queryByText('re_1')).toBeNull()
  })

  it('does not bring back an alert that was closed while it was running', async () => {
    vi.spyOn(paymentAlertsApi, 'resolve').mockResolvedValue(alert(1))
    const list = await open([alert(1), alert(2)])
    const reload = pending()
    list.mockReturnValueOnce(reload.promise)
    openTab('Zahlungswarnungen')
    typeNote('Erledigt')
    list.mockResolvedValue([alert(2)])
    fireEvent.click(screen.getAllByRole('button', { name: 'Als erledigt markieren' })[0])
    await waitFor(() => expect(screen.queryByText('re_1')).toBeNull())
    reload.resolve([alert(1), alert(2)])
    await settle()
    expect(screen.queryByText('re_1')).toBeNull()
    expect(screen.getByText('re_2')).toBeTruthy()
  })
})

it.each([
  [2, 'mind. 2'],
  [0, '?nicht verfügbar'],
])('the menu does not hide that older returns may be missing (%i open in a full page of orders)', async (open, badge) => {
  ordersRequest().mockResolvedValue(Array.from({ length: 100 }, (_, id) =>
    ({ ...order('ACTIVE'), id, status: id < open ? 'RETURN_REQUESTED' : 'PAID' })) as unknown as ApiOrder[])
  render(<AdminPage />)
  await screen.findByText('Übersicht der Plattform')
  expect(screen.getAllByRole('button', { name: /^Rückgaben/ })[0].textContent).toBe(`Rückgaben${badge}`)
})

it('the menu shows the number of the backend, also for returns on orders that are not loaded', async () => {
  vi.spyOn(adminApi.orders, 'countByStatus').mockResolvedValue(3)
  ordersRequest().mockResolvedValue(Array.from({ length: 100 }, (_, id) => ({ ...order('ACTIVE'), id })) as unknown as ApiOrder[])
  render(<AdminPage />)
  await screen.findByText('Übersicht der Plattform')
  expect(screen.getAllByRole('button', { name: /^Rückgaben/ })[0].textContent).toBe('Rückgaben3')
})
