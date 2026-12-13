import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import Settlements from './Settlements'
import { settlementApi } from '@/lib/api'
import type { SettlementRow } from '@/lib/api'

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
    fireEvent.click(await screen.findByText('SEPA + Abrechnen'))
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
    fireEvent.click(await screen.findByText('SEPA + Abrechnen'))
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
