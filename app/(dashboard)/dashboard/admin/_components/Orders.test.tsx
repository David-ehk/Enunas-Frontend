import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import Orders from './Orders'
import { adminApi, FetchError } from '@/lib/api'
import type { ApiOrder } from '@/types/api'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('names the customer of each order and finds the order by it', async () => {
  vi.spyOn(adminApi.orders, 'getAll').mockResolvedValue([
    { id: 1, orderNumber: 'EN-1', buyerId: 7, buyerEmail: 'mia@example.com', status: 'PAID', total: 10, createdAt: '2026-12-20T10:00:00', items: [] },
    { id: 2, orderNumber: 'EN-2', buyerId: 8, buyerEmail: 'tom@example.com', status: 'PAID', total: 10, createdAt: '2026-12-20T10:00:00', items: [] },
  ] as unknown as ApiOrder[])
  render(<Orders customers={[]} />)
  expect(await screen.findByText('mia@example.com')).toBeTruthy()
  fireEvent.change(screen.getByPlaceholderText(/Kundenname/), { target: { value: 'tom@' } })
  expect(screen.getByText('EN-2')).toBeTruthy()
  expect(screen.queryByText('EN-1')).toBeNull()
})

it('keeps the cancel dialog open while the cancel runs, and lets it close after an error', async () => {
  vi.spyOn(adminApi.orders, 'getAll').mockResolvedValue([
    { id: 1, orderNumber: 'EN-1', buyerId: 7, status: 'PAID', total: 84.9, createdAt: '2026-12-20T10:00:00', items: [] },
  ] as unknown as ApiOrder[])
  let refuse: (reason: Error) => void = () => {}
  vi.spyOn(adminApi.orders, 'cancel').mockReturnValue(new Promise((_, reject) => { refuse = reject }))
  render(<Orders customers={[]} />)
  fireEvent.click(within((await screen.findByText('EN-1')).closest('tr')!).getByRole('button'))
  fireEvent.click(screen.getByRole('button', { name: 'Stornieren' }))
  fireEvent.click(screen.getAllByRole('button', { name: 'Stornieren' }).at(-1)!)
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))
  expect(screen.getByRole('button', { name: 'Wird storniert…' })).toBeTruthy()

  refuse(new Error('500'))
  await screen.findAllByRole('button', { name: 'Stornieren' })
  await vi.waitFor(() => expect(screen.queryByRole('button', { name: 'Wird storniert…' })).toBeNull())
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))
  expect(screen.queryByText('Bestellung stornieren')).toBeNull()
})

it('marks an offer order and shows why its commission is smaller', async () => {
  vi.spyOn(adminApi.orders, 'getAll').mockResolvedValue([
    { id: 1, orderNumber: 'EN-1', buyerId: 7, status: 'PAID', total: 112.1, createdAt: '2026-12-20T10:00:00', items: [],
      upsellOfferId: 3, upsellDiscountAmount: 11.9, upsellMargin: { commissionBefore: 18, commissionAfter: 8 } },
    { id: 2, orderNumber: 'EN-2', buyerId: 7, status: 'PAID', total: 10, createdAt: '2026-12-20T10:00:00', items: [] },
  ] as unknown as ApiOrder[])
  render(<Orders customers={[]} />)
  const row = (await screen.findByText('EN-1')).closest('tr')!
  expect(within(row).getByText('Angebot')).toBeTruthy()
  expect(within(screen.getByText('EN-2').closest('tr')!).queryByText('Angebot')).toBeNull()

  fireEvent.click(within(row).getByRole('button'))
  const box = screen.getByRole('region', { name: 'Angebot nach dem Kauf' })
  expect(box.textContent).toMatch(/Rabatt für den Kunden.*11,90/)
  expect(box.textContent).toMatch(/Provision ohne Angebot.*18,00/)
  expect(box.textContent).toMatch(/Kosten für Enunas.*10,00/)
  expect(box.textContent).toMatch(/Provision übrig.*8,00/)
})

it('does not show orders that could not be loaded as an empty list', async () => {
  vi.spyOn(adminApi.orders, 'getAll').mockRejectedValue(new Error('500'))
  render(<Orders customers={[]} />)
  expect(await screen.findByText('Bestellungen konnten nicht geladen werden.')).toBeTruthy()
  expect(screen.queryByText('Keine Bestellungen gefunden.')).toBeNull()
  expect(screen.getByRole('heading', { name: /^Bestellungen/ }).textContent).toBe('Bestellungen')
})

it('tells the admin not to try again when the refund was issued but the order was not cancelled', async () => {
  vi.spyOn(adminApi.orders, 'getAll').mockResolvedValue([
    { id: 1, orderNumber: 'EN-1', buyerId: 7, status: 'PAID', total: 84.9, createdAt: '2026-12-20T10:00:00', items: [] },
  ] as unknown as ApiOrder[])
  vi.spyOn(adminApi.orders, 'cancel').mockRejectedValue(new FetchError(409,
    'Order EN-1 shipped while the refund was in flight. The refund was issued and recorded; the order was NOT cancelled.'))
  render(<Orders customers={[]} />)
  fireEvent.click(within((await screen.findByText('EN-1')).closest('tr')!).getByRole('button'))
  fireEvent.click(screen.getByRole('button', { name: 'Stornieren' }))
  fireEvent.click(screen.getAllByRole('button', { name: 'Stornieren' }).at(-1)!)
  expect(await screen.findByText(/Die Erstattung wurde ausgelöst.*NICHT storniert.*nicht erneut versuchen/)).toBeTruthy()
  expect(screen.queryByText(/Mollie hat die Erstattung nicht bestätigt/)).toBeNull()
})

it('sends the admin to Mollie when a cancel gets no answer', async () => {
  vi.spyOn(adminApi.orders, 'getAll').mockResolvedValue([
    { id: 1, orderNumber: 'EN-1', buyerId: 7, status: 'PAID', total: 84.9, createdAt: '2026-12-20T10:00:00', items: [] },
  ] as unknown as ApiOrder[])
  vi.spyOn(adminApi.orders, 'cancel').mockRejectedValue(new TypeError('Failed to fetch'))
  render(<Orders customers={[]} />)
  fireEvent.click(within((await screen.findByText('EN-1')).closest('tr')!).getByRole('button'))
  fireEvent.click(screen.getByRole('button', { name: 'Stornieren' }))
  fireEvent.click(screen.getAllByRole('button', { name: 'Stornieren' }).at(-1)!)
  expect(await screen.findByText(/^Keine klare Antwort vom Server.*in Mollie prüfen/)).toBeTruthy()
  expect(screen.queryByText(/NICHT storniert/)).toBeNull()
})

it('lists every order under one status tab, also a partly shipped one and a return in progress', async () => {
  const order = (id: number, status: string) => ({ id, orderNumber: `EN-${id}`, status, total: 10, createdAt: '2026-12-20T10:00:00', items: [] })
  vi.spyOn(adminApi.orders, 'getAll').mockResolvedValue([
    order(1, 'PARTIALLY_SHIPPED'), order(2, 'RETURN_APPROVED'), order(3, 'RETURN_RECEIVED'), order(4, 'SHIPPED'), order(5, 'RETURN_REQUESTED'),
  ] as unknown as ApiOrder[])
  render(<Orders customers={[]} />)
  await screen.findByText('EN-1')
  const listed = () => screen.queryAllByText(/^EN-\d$/).map(e => e.textContent).sort()
  fireEvent.click(screen.getByRole('button', { name: 'Versandt' }))
  expect(listed()).toEqual(['EN-1', 'EN-4'])
  fireEvent.click(screen.getByRole('button', { name: 'Rückgabe' }))
  expect(listed()).toEqual(['EN-2', 'EN-3', 'EN-5'])
})

describe('changing the status by hand', () => {
  const show = async (...statuses: string[]) => {
    vi.spyOn(adminApi.orders, 'getAll').mockResolvedValue(statuses.map((status, i) => (
      { id: i + 1, orderNumber: `EN-${i + 1}`, status, total: 10, createdAt: '2026-12-20T10:00:00', items: [] }
    )) as unknown as ApiOrder[])
    render(<Orders customers={[]} />)
    await screen.findByText('EN-1')
  }
  const toggle = (orderNumber: string) => fireEvent.click(within(screen.getByText(orderNumber).closest('tr')!).getByRole('button'))
  const picker = () => screen.getByDisplayValue<HTMLSelectElement>('Status ändern…')
  const choose = (status: string) => {
    fireEvent.change(picker(), { target: { value: status } })
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }))
  }
  const offered = () => [...picker().options].map(o => o.value)

  it('does not offer PAID while the customer has not paid', async () => {
    await show('PENDING', 'SHIPPING_PROBLEM')
    toggle('EN-1')
    expect(offered()).not.toContain('PAID')
    toggle('EN-2')
    expect(offered()).toContain('PAID')
  })

  it('forgets the chosen status when another order is opened', async () => {
    await show('PAID', 'PAID')
    toggle('EN-1')
    fireEvent.change(picker(), { target: { value: 'SHIPPED' } })
    toggle('EN-2')
    expect(picker().value).toBe('')
    expect(screen.queryByRole('button', { name: 'Speichern' })).toBeNull()
  })

  it.each([
    ['PAID', 'SHIPPED', /Alle Marken.*als versandt markiert.*E-Mail/],
    ['SHIPPED', 'DELIVERED', /Widerrufsfrist von 14 Tagen/],
  ])('asks before %s becomes %s and says what happens', async (from, to, consequence) => {
    const update = vi.spyOn(adminApi.orders, 'updateStatus').mockResolvedValue({ id: 1, status: to } as unknown as ApiOrder)
    await show(from)
    toggle('EN-1')
    choose(to)
    expect(update).not.toHaveBeenCalled()
    expect(screen.getByText(consequence)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Status ändern' }))
    await vi.waitFor(() => expect(screen.queryByText(consequence)).toBeNull())
    expect(update.mock.calls).toEqual([[1, to]])
  })

  it('shows in the question why the change was refused', async () => {
    vi.spyOn(adminApi.orders, 'updateStatus').mockRejectedValue(new FetchError(409, 'Invalid status transition: CANCELLED → SHIPPED'))
    await show('PAID')
    toggle('EN-1')
    choose('SHIPPED')
    fireEvent.click(screen.getByRole('button', { name: 'Status ändern' }))
    expect(await screen.findByText('Nicht möglich: Der Status kann nicht von „Storniert“ auf „Versandt“ geändert werden.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Status ändern' })).toBeTruthy()
  })

  it('shows beside the order why a change without a question was refused', async () => {
    vi.spyOn(adminApi.orders, 'updateStatus').mockRejectedValue(new FetchError(403, 'Dafür fehlt dir die Berechtigung.'))
    await show('PAID')
    toggle('EN-1')
    choose('MANUAL_REVIEW')
    expect(await screen.findByText('Dafür fehlt dir die Berechtigung.')).toBeTruthy()
  })

  it('does not claim that nothing changed when the server gave no clear answer', async () => {
    vi.spyOn(adminApi.orders, 'updateStatus').mockRejectedValue(new TypeError('Failed to fetch'))
    await show('PAID')
    toggle('EN-1')
    choose('MANUAL_REVIEW')
    expect(await screen.findByText(/^Keine klare Antwort vom Server.*neu laden/)).toBeTruthy()
  })
})

it('shows a shipping problem of a brand in German, with its text and time when they are there', async () => {
  vi.spyOn(adminApi.orders, 'getAll').mockResolvedValue([
    { id: 1, orderNumber: 'EN-1', buyerId: 7, status: 'PAID', total: 10, createdAt: '2026-12-20T10:00:00', items: [], shipments: [
      { brandId: 5, brandName: 'Alpha', status: 'PROBLEM', problemDescription: 'Adresse unklar', problemReportedAt: '2026-12-20T12:00:00' },
      { brandId: 6, brandName: 'Beta', status: 'PROBLEM' },
    ] },
  ] as unknown as ApiOrder[])
  render(<Orders customers={[]} />)
  fireEvent.click(within((await screen.findByText('EN-1')).closest('tr')!).getByRole('button'))
  expect(screen.getAllByText('Problem gemeldet')).toHaveLength(2)
  expect(screen.queryByText('PROBLEM')).toBeNull()
  const time = new Date('2026-12-20T12:00:00Z').toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })
  expect(screen.getByText(`Adresse unklar (${time})`)).toBeTruthy()
  expect(screen.queryByText(/undefined|Invalid|\(\)/)).toBeNull()
})

it('marks an order with a problem reported by a brand and finds it with the filter', async () => {
  vi.spyOn(adminApi.orders, 'getAll').mockResolvedValue([
    { id: 1, orderNumber: 'EN-1', buyerId: 7, status: 'PAID', total: 10, createdAt: '2026-12-20T10:00:00', items: [], shipments: [{ status: 'PROBLEM' }] },
    { id: 2, orderNumber: 'EN-2', buyerId: 8, status: 'PAID', total: 10, createdAt: '2026-12-20T10:00:00', items: [], shipments: [{ status: 'PENDING' }] },
  ] as unknown as ApiOrder[])
  render(<Orders customers={[]} />)
  const row = (await screen.findByText('EN-1')).closest('tr')!
  expect(within(row).getByText('Versandproblem')).toBeTruthy()
  expect(within(screen.getByText('EN-2').closest('tr')!).queryByText('Versandproblem')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /^Versandproblem/ }))
  expect(screen.getByText('EN-1')).toBeTruthy()
  expect(screen.queryByText('EN-2')).toBeNull()
})

it('forgets a reported problem once the order is cancelled', async () => {
  vi.spyOn(adminApi.orders, 'getAll').mockResolvedValue([
    { id: 1, orderNumber: 'EN-1', buyerId: 7, status: 'CANCELLED', total: 10, createdAt: '2026-12-20T10:00:00', items: [], shipments: [{ status: 'PROBLEM' }] },
  ] as unknown as ApiOrder[])
  render(<Orders customers={[]} />)
  const row = (await screen.findByText('EN-1')).closest('tr')!
  expect(within(row).queryByText('Versandproblem')).toBeNull()
})
