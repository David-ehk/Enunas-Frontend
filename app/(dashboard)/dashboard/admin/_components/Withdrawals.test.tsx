// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { FetchError } from '@/lib/api/fetcher'
import Withdrawals from './Withdrawals'

const api = vi.hoisted(() => ({ adminList: vi.fn(), adminRefund: vi.fn() }))
vi.mock('@/lib/api/modules/withdrawalApi', () => ({ withdrawalApi: api }))

const item = (itemId: number, brandId: number, brandName: string, notShippedConfirmed: boolean) => ({
  itemId, productName: 'P', brandId, brandName, size: null, color: null, quantity: 1,
  status: 'NOT_SHIPPED', deadline: null, withdrawable: false, reasonNotWithdrawable: 'ALREADY_WITHDRAWN',
  notShippedConfirmed, returnStatus: null,
})
const declaration = {
  declarationId: 7, orderNumber: 'ENS-1', email: 'a@b.de', receivedAt: '2026-12-10T10:00:00Z',
  items: [item(41, 1, 'Marke A', true), item(42, 2, 'Marke B', false)], refundOpen: true, note: null,
}

beforeEach(() => {
  api.adminList.mockResolvedValue({ content: [declaration], totalPages: 1 })
  api.adminRefund.mockResolvedValue(declaration)
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('Withdrawals refund per brand', () => {
  it.each([
    { brand: 'Marke B', itemIds: [42], withoutBrandAnswer: true, colour: 'rgb(122, 92, 30)' },
    { brand: 'Marke A', itemIds: [41], withoutBrandAnswer: false, colour: 'rgb(55, 14, 77)' },
  ])('names $brand in the dialog and refunds only its items', async ({ brand, itemIds, withoutBrandAnswer, colour }) => {
    render(<Withdrawals />)
    const button = (await screen.findByText(brand, { exact: true })).parentElement!.querySelector('button')!
    fireEvent.click(button)

    expect(api.adminRefund).not.toHaveBeenCalled()
    expect(screen.getByText(`ENS-1 · ${brand}`)).toBeTruthy()
    expect(button.getAttribute('aria-label')).toBe(`Erstatten: ${brand}`)
    const submit = screen.getByRole('button', { name: 'Erstatten' })
    expect(submit.style.background).toBe(colour)

    fireEvent.click(submit)
    await waitFor(() => expect(screen.queryByText(`ENS-1 · ${brand}`)).toBeNull())
    expect(api.adminRefund).toHaveBeenCalledTimes(1)
    expect(api.adminRefund).toHaveBeenCalledWith(7, itemIds, withoutBrandAnswer)
  })
})

describe('Withdrawals refund conflict', () => {
  it('closes the dialog after a 409, shows the message in the row and reloads', async () => {
    api.adminRefund.mockRejectedValue(new FetchError(409, 'Konflikt', 'Nichts zu erstatten: schon erstattet.'))
    render(<Withdrawals />)
    fireEvent.click(await screen.findByRole('button', { name: 'Erstatten: Marke A' }))
    fireEvent.click(screen.getByRole('button', { name: 'Erstatten' }))

    const message = await screen.findByText('Nichts zu erstatten: schon erstattet.')
    expect(message.closest('tr')!.textContent).toContain('ENS-1')
    expect(screen.queryByText('ENS-1 · Marke A')).toBeNull()
    await waitFor(() => expect(api.adminList).toHaveBeenCalledTimes(2))
  })
})

describe('Withdrawals refund due date', () => {
  it('shows the due date while a refund is open', async () => {
    render(<Withdrawals />)
    expect(await screen.findByText('Erstattung fällig bis 24.12.2026')).toBeTruthy()
  })

  it('shows no due date once everything is refunded', async () => {
    const items = declaration.items.map(i => ({ ...i, reasonNotWithdrawable: 'CANCELLED' }))
    api.adminList.mockResolvedValue({ content: [{ ...declaration, items, refundOpen: false }], totalPages: 1 })
    render(<Withdrawals />)
    await screen.findByText('ENS-1')
    expect(screen.queryByText(/fällig/)).toBeNull()
  })
})

describe('Withdrawals that could not be loaded', () => {
  it('are not called "Keine Widerrufe" and have no count, also while they load again', async () => {
    api.adminList.mockRejectedValueOnce(new FetchError(500, 'Serverfehler.'))
    render(<Withdrawals />)
    expect(await screen.findByText('Serverfehler.')).toBeTruthy()
    expect(screen.queryByText('Keine Widerrufe')).toBeNull()
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Widerrufe')

    api.adminList.mockReturnValueOnce(new Promise(() => {}))
    fireEvent.click(screen.getByRole('button', { name: 'Erneut laden' }))
    await waitFor(() => expect(screen.queryByText('Serverfehler.')).toBeNull())
    expect(screen.queryByText('Keine Widerrufe')).toBeNull()
  })

  it('are called "Keine Widerrufe" only when the list is loaded and empty', async () => {
    api.adminList.mockResolvedValue({ content: [], totalPages: 0 })
    render(<Withdrawals />)
    expect(await screen.findByText('Keine Widerrufe')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Widerrufe0')
  })
})

it('shows the note of the customer as plain text, never as HTML', async () => {
  const note = 'Größe < M & <b>zu weit</b>'
  api.adminList.mockResolvedValue({ content: [{ ...declaration, note }], totalPages: 1 })
  const { container } = render(<Withdrawals />)
  expect(await screen.findByText(note)).toBeTruthy()
  expect(container.querySelector('b')).toBeNull()
})

it('keeps a withdrawal open while one of its refunds is unclear', async () => {
  const items = [{ ...item(41, 1, 'Marke A', true), reasonNotWithdrawable: 'CANCELLED', refundUnclear: true }]
  api.adminList.mockResolvedValue({ content: [{ ...declaration, items, refundOpen: false }], totalPages: 1 })
  render(<Withdrawals />)
  expect(await screen.findByText('Erstattung ungeklärt, bitte in der Bestellung klären')).toBeTruthy()
  expect(screen.queryByText('erstattet')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Erstatten: Marke A' })).toBeNull()
  expect(screen.getByText('Erstattung fällig bis 24.12.2026')).toBeTruthy()
  expect(screen.getByText('1 Widerruf mit offener Erstattung.')).toBeTruthy()
})
