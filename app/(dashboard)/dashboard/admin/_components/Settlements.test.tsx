import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act, render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import Settlements from './Settlements'
import { adminApi, settlementApi } from '@/lib/api'
import type { SettlementRow } from '@/lib/api'
import { paymentAlertsApi, type PaymentAlert } from '@/lib/api/modules/paymentAlertsApi'
import type { AdminPayout, ApiOrder } from '@/types/api'

const SEEDED = ['Velva Athletic', 'Noir Atelier']
const LS = 'enunas_admin_settlements_'

const row = (extra: Partial<SettlementRow> = {}): SettlementRow => ({
  brandId: 42, brandName: 'Echte Marke', domestic: true, vatId: 'DE1', taxNumber: null,
  commissionNet: 100, commissionVat: 19, commissionGross: 119, payoutAmount: 500,
  orderCount: 3, refundCount: 0, isCreditNote: false, ...extra,
})

beforeEach(() => {
  localStorage.clear()
  vi.spyOn(settlementApi, 'getDashboard').mockResolvedValue({ totalPaid: 0, totalPending: 0 })
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

const noSeeds = () => SEEDED.forEach(n => expect(screen.queryByText(n)).toBeNull())

describe('admin settlements screen', () => {
  it('emptyBackend_showsEmptyState_noSeededBrands', async () => {
    vi.spyOn(settlementApi, 'getSettlements').mockResolvedValue([])
    render(<Settlements />)
    await screen.findByText(/alles abgerechnet/)
    noSeeds()
    expect(screen.queryByText(/Vorschaudaten/)).toBeNull()
  })

  it('backendError_showsError_noRows', async () => {
    vi.spyOn(settlementApi, 'getSettlements').mockRejectedValue(new Error('boom'))
    render(<Settlements />)
    await screen.findByText('Erneut versuchen')
    noSeeds()
    expect(screen.queryByText(/Vorschaudaten/)).toBeNull()
  })

  it('clearsLegacySeedKeysOnLoad', async () => {
    const seed = JSON.stringify({ '2026-04': [row({ brandName: 'Velva Athletic' })] })
    for (const k of ['open', 'settled', 'trend']) localStorage.setItem(LS + k, seed)
    localStorage.setItem(LS + 'ver', 'v3')
    vi.spyOn(settlementApi, 'getSettlements').mockResolvedValue([])
    render(<Settlements />)
    await screen.findByText(/alles abgerechnet/)
    expect(localStorage.getItem(LS + 'open')).toBeNull()
    expect(localStorage.getItem(LS + 'trend')).toBeNull()
    expect(localStorage.getItem(LS + 'ver')).toBeNull()
    expect(localStorage.getItem(LS + 'settled') ?? '').not.toContain('Velva')
  })

  it('settleSuccess_movesRowToSettledArchive', async () => {
    vi.spyOn(settlementApi, 'getSettlements').mockResolvedValue([row()])
    const mark = vi.spyOn(settlementApi, 'markSettled').mockResolvedValue(row())
    render(<Settlements />)
    fireEvent.click(await screen.findByText('Abrechnen'))
    fireEvent.change(screen.getByPlaceholderText('LEX-2026-06-001'), { target: { value: 'LEX-1' } })
    fireEvent.click(screen.getByText('Als abgerechnet markieren'))
    await waitFor(() => expect(mark).toHaveBeenCalledWith(42, expect.stringMatching(/^\d{4}-\d{2}$/), 'LEX-1'))
    await waitFor(() => expect(screen.queryByText('Echte Marke')).toBeNull())
    fireEvent.click(screen.getByText('Abgerechnet'))
    await screen.findByText('Echte Marke')
    expect(screen.getByText('Nur in diesem Browser gespeichert. Maßgeblich ist lexoffice.')).toBeTruthy()
  })
})

describe('reverse charge (ISS-0042)', () => {
  const show = async (extra: Partial<SettlementRow>) => {
    vi.spyOn(settlementApi, 'getSettlements').mockResolvedValue([row(extra)])
    render(<Settlements />)
    fireEvent.click(await screen.findByText('Abrechnen'))
  }

  it('euBrand_dialogGivesInvoiceWording_andRequiresInvoiceNumber', async () => {
    await show({ domestic: false, euBrand: true, vatId: 'FR12345678901' })
    expect(screen.getByText('Steuerschuldnerschaft des Leistungsempfängers')).toBeTruthy()
    expect(screen.queryByText(/geprüft/)).toBeNull()
    expect(screen.queryByText(/[Ff]iktiv/)).toBeNull()
    const confirm = screen.getByText('Als abgerechnet markieren') as HTMLButtonElement
    expect(confirm.disabled).toBe(true)
    fireEvent.change(screen.getByPlaceholderText('LEX-2026-06-001'), { target: { value: 'LEX-2' } })
    expect(confirm.disabled).toBe(false)
  })

  it('nonEuBrand_isNotSentToTheZm', async () => {
    await show({ domestic: false, euBrand: false, vatId: null })
    expect(screen.getAllByText('Drittland').length).toBeGreaterThan(0)
    expect(screen.queryByText('Steuerschuldnerschaft des Leistungsempfängers')).toBeNull()
    expect(screen.getAllByText(/nicht in die ZM/).length).toBeGreaterThan(0)
    expect(screen.queryByText(/keine USt-Id/i)).toBeNull()
  })
})

describe('money that could not be loaded', () => {
  const kpi = (label: string) => screen.getAllByText(label)[0].parentElement!.textContent

  it('is not shown as 0 in the figures of the month', async () => {
    vi.spyOn(settlementApi, 'getSettlements').mockRejectedValue(new Error('500'))
    render(<Settlements />)
    await screen.findByText('Erneut versuchen')
    expect(kpi('Anteil der Marken')).toBe('Anteil der Markennicht verfügbar')
    expect(kpi('Σ Provision brutto')).toBe('Σ Provision bruttonicht verfügbar')
    expect(kpi('Brands diesen Monat')).toBe('Brands diesen Monatnicht verfügbar')
  })

  it('is not shown as "no payouts" or 0 in the payouts', async () => {
    vi.spyOn(settlementApi, 'getSettlements').mockResolvedValue([])
    vi.spyOn(adminApi.brands, 'getAll').mockResolvedValue([])
    const payouts = vi.spyOn(adminApi.payouts, 'getAll').mockRejectedValue(new Error('500'))
    render(<Settlements />)
    fireEvent.click(screen.getByRole('button', { name: 'Auszahlungen' }))
    const list = (await screen.findByRole('heading', { name: 'Payouts' })).closest('section')!
    await waitFor(() => expect(list.textContent).toBe('PayoutsAuszahlungen konnten nicht geladen werden.'))
    expect(screen.queryByText(/^(Ausstehend|Genehmigt|Bezahlt) · 0$/)).toBeNull()

    payouts.mockResolvedValue([])
    fireEvent.click(screen.getByTitle('Ansicht neu laden'))
    expect(await screen.findByText(/^Keine Payouts vorhanden/)).toBeTruthy()
  })
})

it('keeps the settle dialog open while it submits, so the month cannot be changed meanwhile', async () => {
  vi.spyOn(settlementApi, 'getSettlements').mockResolvedValue([row()])
  let answer: (settled: SettlementRow) => void = () => {}
  vi.spyOn(settlementApi, 'markSettled').mockReturnValue(new Promise(resolve => { answer = resolve }))
  render(<Settlements />)
  fireEvent.click(await screen.findByText('Abrechnen'))
  fireEvent.change(screen.getByPlaceholderText('LEX-2026-06-001'), { target: { value: 'LEX-1' } })
  fireEvent.click(screen.getByText('Als abgerechnet markieren'))

  const cancel = screen.getByRole('button', { name: 'Abbrechen' })
  const dialog = cancel.parentElement!.parentElement!
  const cross = dialog.querySelector('button')!
  const backdrop = dialog.parentElement!.previousElementSibling!
  for (const way of [cancel, cross, backdrop]) {
    fireEvent.click(way)
    expect(screen.getByText('Wird markiert…')).toBeTruthy()
  }

  answer(row())
  await waitFor(() => expect(screen.queryByPlaceholderText('LEX-2026-06-001')).toBeNull())
})

describe('payment alerts beside the payouts', () => {
  const alert = (over: Partial<PaymentAlert> = {}): PaymentAlert => ({
    id: 1, orderId: 42, orderNumber: 'EN-42', type: 'CHARGEBACK', providerReference: 'chb_1', amount: 119,
    detectedAt: '2026-12-20T09:15:00', resolvedAt: null, resolvedByAdminEmail: null, resolutionNote: null, ...over,
  })
  const orderOf = (id: number, brandId: number) =>
    ({ id, status: 'PAID', shipments: [{ brandId, brandName: `Marke ${brandId}`, status: 'SHIPPED' }] }) as unknown as ApiOrder
  const payout = (id: string, brandPartnerId: number, status: string) =>
    ({ id, brandPartnerId, amount: 100, status, createdAt: '2026-12-20T10:00:00' }) as unknown as AdminPayout
  const brandRow = (brandId: number) => screen.getByText(`Marke ${brandId}`).closest('tr')!.textContent

  const show = async (alerts: PaymentAlert[], orders: ApiOrder[], payouts: AdminPayout[]) => {
    vi.spyOn(settlementApi, 'getSettlements').mockResolvedValue([])
    vi.spyOn(adminApi.brands, 'getAll').mockResolvedValue(
      [7, 8].map(id => ({ id, brandName: `Marke ${id}` })) as unknown as Awaited<ReturnType<typeof adminApi.brands.getAll>>)
    vi.spyOn(adminApi.payouts, 'getAll').mockResolvedValue(payouts)
    render(<Settlements paymentAlerts={alerts} orders={orders} />)
    fireEvent.click(screen.getByRole('button', { name: 'Auszahlungen' }))
    await screen.findByText('Marke 7')
  }

  it('say for each alert whether it is booked, and never that all are not booked', async () => {
    vi.spyOn(paymentAlertsApi, 'missingOrders').mockResolvedValue([])
    await show([alert({ bookingStatus: 'BOOKED' }), alert({ id: 2, orderNumber: 'EN-43', type: 'EXTERNAL_REFUND' })],
      [orderOf(42, 7)], [payout('1', 7, 'PENDING')])
    expect(screen.getByText('EN-42').closest('li')!.textContent).toContain('Dem Guthaben der Marke bereits abgezogen.')
    expect(screen.getByText('EN-43').closest('li')!.textContent).toContain('Nicht gebucht.')
    expect(screen.queryByText(/enthalten diese Beträge noch/)).toBeNull()
  })

  it('make every open payout without a warning say "Warnungen unbekannt" while the brand of one alert is not known', async () => {
    vi.spyOn(paymentAlertsApi, 'missingOrders').mockResolvedValue([])
    await show([alert(), alert({ id: 2, orderId: 99, orderNumber: 'EN-99' })],
      [orderOf(42, 7)], [payout('1', 7, 'PENDING'), payout('2', 8, 'PENDING')])
    expect(brandRow(7)).toContain('1 Warnung')
    expect(brandRow(7)).not.toContain('Warnungen unbekannt')
    expect(brandRow(8)).toContain('Warnungen unbekannt')
  })

  it('do not mark other brands when the brand of every alert is known', async () => {
    vi.spyOn(paymentAlertsApi, 'missingOrders').mockResolvedValue([orderOf(99, 7)])
    await show([alert(), alert({ id: 2, orderId: 99, orderNumber: 'EN-99' })],
      [orderOf(42, 7)], [payout('1', 7, 'PENDING'), payout('2', 8, 'PENDING')])
    await waitFor(() => expect(brandRow(7)).toContain('2 Warnungen'))
    expect(brandRow(8)).not.toContain('Warnungen unbekannt')
  })
})

describe('the month and its tabs', () => {
  const tab = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

  it('keep their rows when the open tab is clicked again', async () => {
    vi.spyOn(settlementApi, 'getSettlements').mockResolvedValue([row()])
    render(<Settlements />)
    await screen.findAllByText('Echte Marke')
    tab('Offen')
    expect(screen.queryAllByText('Echte Marke').length).toBeGreaterThan(0)
  })

  it('show the figures of the month only in "Offen", and no 0 while they load', async () => {
    vi.spyOn(adminApi.payouts, 'getAll').mockResolvedValue([])
    vi.spyOn(adminApi.brands, 'getAll').mockResolvedValue([])
    vi.spyOn(settlementApi, 'getSettlements').mockReturnValue(new Promise(() => {}))
    render(<Settlements />)
    expect(screen.getByText('Anteil der Marken').parentElement!.textContent).toBe('Anteil der Marken…')
    expect(screen.getByText('Brands diesen Monat').parentElement!.textContent).toBe('Brands diesen Monat…')
    for (const other of ['Auszahlungen', 'Abgerechnet']) {
      tab(other)
      expect(screen.queryByText('Anteil der Marken')).toBeNull()
      expect(screen.queryByText('Brands diesen Monat')).toBeNull()
    }
    await screen.findByText(/^Keine abgerechneten Einträge/)
  })

  it('do not show an older month whose answer comes last', async () => {
    const answers: Record<string, (rows: SettlementRow[]) => void> = {}
    vi.spyOn(settlementApi, 'getSettlements').mockImplementation(month => new Promise(resolve => { answers[month] = resolve }))
    const { container } = render(<Settlements />)
    const month = container.querySelector<HTMLInputElement>('input[type="month"]')!
    fireEvent.change(month, { target: { value: '2026-06' } })
    fireEvent.change(month, { target: { value: '2026-07' } })
    await act(async () => answers['2026-07']([row({ brandName: 'Juli-Marke' })]))
    await act(async () => answers['2026-06']([row({ brandName: 'Juni-Marke' })]))
    expect(screen.queryAllByText('Juli-Marke').length).toBeGreaterThan(0)
    expect(screen.queryByText('Juni-Marke')).toBeNull()
  })

  it('have no count beside "Offene Abrechnungen" when the month could not be loaded', async () => {
    vi.spyOn(settlementApi, 'getSettlements').mockRejectedValue(new Error('500'))
    render(<Settlements />)
    await screen.findByText('Erneut versuchen')
    expect(screen.getByRole('heading', { name: /^Offene Abrechnungen/ }).textContent).toBe('Offene Abrechnungen')
  })
})

describe('payouts', () => {
  const show = async (status: string, paymentAlerts?: null) => {
    vi.spyOn(settlementApi, 'getSettlements').mockResolvedValue([])
    vi.spyOn(adminApi.brands, 'getAll').mockResolvedValue([])
    vi.spyOn(adminApi.payouts, 'getAll').mockResolvedValue([{ id: '3', brandPartnerId: 7, amount: 119, status, createdAt: '2026-12-20T10:00:00' }] as unknown as AdminPayout[])
    render(<Settlements paymentAlerts={paymentAlerts} />)
    fireEvent.click(screen.getByRole('button', { name: 'Auszahlungen' }))
    await screen.findByText('Brand #7')
  }

  it('are marked as paid once, however often Enter is pressed', async () => {
    const paid = vi.spyOn(adminApi.payouts, 'markPaid').mockReturnValue(new Promise(() => {}))
    await show('APPROVED')
    fireEvent.click(screen.getByRole('button', { name: 'Als bezahlt markieren' }))
    const reference = screen.getByPlaceholderText(/SEPA-Transaktionsreferenz/)
    fireEvent.change(reference, { target: { value: 'SEPA-1' } })
    fireEvent.keyDown(reference, { key: 'Enter' })
    fireEvent.keyDown(reference, { key: 'Enter' })
    expect(paid).toHaveBeenCalledTimes(1)
  })

  const openCancel = () => fireEvent.click(screen.getByRole('button', { name: /^Auszahlung an Brand #7 über 119,00\s€ stornieren$/ }))

  it('are cancelled only after a question that names brand and amount', async () => {
    const cancel = vi.spyOn(adminApi.payouts, 'cancel').mockResolvedValue({} as AdminPayout)
    await show('PENDING')
    openCancel()
    expect(cancel).not.toHaveBeenCalled()
    expect(screen.getByText(/^Brand #7 · 119,00\s€$/)).toBeTruthy()
    expect(screen.queryByText(/Schon überwiesen/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Stornieren' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Abbrechen' })).toBeNull())
    expect(cancel.mock.calls).toEqual([['3']])
    expect(screen.getByText('Storniert')).toBeTruthy()
  })

  it('that are approved warn before the cancel that the money may already be transferred', async () => {
    const cancel = vi.spyOn(adminApi.payouts, 'cancel')
    await show('APPROVED')
    openCancel()
    expect(screen.getByText(/Schon überwiesen\? Dann nicht stornieren, sondern als bezahlt markieren\./)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))
    expect(cancel).not.toHaveBeenCalled()
  })

  it('keep the question open with the error when the cancel fails', async () => {
    vi.spyOn(adminApi.payouts, 'cancel').mockRejectedValue(new Error('500'))
    await show('PENDING')
    openCancel()
    fireEvent.click(screen.getByRole('button', { name: 'Stornieren' }))
    expect(await screen.findByText(/^Stornieren fehlgeschlagen/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))
    expect(screen.queryByText(/^Stornieren fehlgeschlagen/)).toBeNull()
  })

  it('that are already approved do not say "Warnungen unbekannt"', async () => {
    await show('APPROVED', null)
    expect(screen.queryByText('Warnungen unbekannt')).toBeNull()
  })
})

it('lets the settle dialog close again after a failed attempt', async () => {
  vi.spyOn(settlementApi, 'getSettlements').mockResolvedValue([row()])
  vi.spyOn(settlementApi, 'markSettled').mockRejectedValue(new Error('500'))
  render(<Settlements />)
  fireEvent.click(await screen.findByText('Abrechnen'))
  fireEvent.change(screen.getByPlaceholderText('LEX-2026-06-001'), { target: { value: 'LEX-1' } })
  fireEvent.click(screen.getByText('Als abgerechnet markieren'))
  await screen.findByText(/^Abrechnen von Echte Marke fehlgeschlagen/)
  expect(screen.queryByText('Wird markiert…')).toBeNull()
  fireEvent.click(screen.getByText('Abrechnen'))
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))
  expect(screen.queryByPlaceholderText('LEX-2026-06-001')).toBeNull()
})

const ONLY_PAYOUTS = 'Überweisen nur im Tab „Auszahlungen“'

// A payout pays the brand's balance, every week. The month in "Offen" is the same money again:
// SettlementService.settle only stores a marker and lowers no balance.
it('never asks for a transfer of the month, open or closed', async () => {
  vi.spyOn(settlementApi, 'getSettlements').mockResolvedValue([row()])
  const { container } = render(<Settlements />)
  const texts = () => screen.queryAllByText(/überweis|SEPA/i).map(e => e.textContent)
  await screen.findByText('Echte Marke')
  expect(texts()).toEqual([ONLY_PAYOUTS, ONLY_PAYOUTS])

  fireEvent.click(screen.getByText('Abrechnen'))
  expect(texts()).toEqual([ONLY_PAYOUTS, ONLY_PAYOUTS])
  expect(screen.getByText('Auszahlungen der Marke im Tab „Auszahlungen“ kontrolliert')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))

  const month = container.querySelector<HTMLInputElement>('input[type=month]')!
  fireEvent.change(month, { target: { value: month.max } })
  await screen.findByText(/Periode noch nicht abgeschlossen/)
  await screen.findByText('Echte Marke')
  expect(texts()).toEqual([ONLY_PAYOUTS, ONLY_PAYOUTS])
})
