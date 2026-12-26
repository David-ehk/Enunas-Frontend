import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import Discounts from './Discounts'
import { discountsApi, FetchError } from '@/lib/api'
import type { DiscountResponse } from '@/types/api'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

const figure = (label: string) => screen.getByText(label).parentElement!.textContent

it('shows no 0 for discount codes that could not be loaded', async () => {
  vi.spyOn(discountsApi.brand, 'list').mockRejectedValue(new Error('500'))
  render(<Discounts />)
  expect(await screen.findByText('Rabattcodes konnten nicht geladen werden.')).toBeTruthy()
  for (const label of ['Aktive Codes', 'Verwendungen', 'Ø Rabatt']) expect(figure(label)).toContain('nicht verfügbar')
  expect(screen.queryByText(/0 gesamt/)).toBeNull()
})

const code = (over: Partial<DiscountResponse> = {}): DiscountResponse => ({
  id: 3, code: 'SALE7', type: 'BRAND', percent: 0.07, brandId: 5, brandName: 'Marke', validFrom: null, validUntil: null,
  maxUses: null, usedCount: 0, active: true, approvalStatus: 'APPROVED', rejectionReason: null, version: 7,
  createdByUserId: 1, createdAt: '2026-12-01T10:00:00', updatedAt: '2026-12-01T10:00:00', ...over,
})

async function show(over: Partial<DiscountResponse>) {
  vi.spyOn(discountsApi.brand, 'list').mockResolvedValue([code(over)])
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  render(<Discounts />)
  return within((await screen.findByText('SALE7')).closest('tr')!)
}

it('a waiting code does not read as active', async () => {
  const row = await show({ approvalStatus: 'WAITING' })
  expect(row.getByText('Wartet auf Freigabe')).toBeTruthy()
  expect(figure('Aktive Codes')).toMatch(/0.*1 gesamt/)
})

it('a rejected code names the reason and the next step', async () => {
  const row = await show({ approvalStatus: 'REJECTED', rejectionReason: 'Zu hoch' })
  expect(row.getByText('Abgelehnt')).toBeTruthy()
  expect(row.getByText('Grund: Zu hoch')).toBeTruthy()
  expect(row.getByText('Ändere den Code, dann prüfen wir ihn noch einmal.')).toBeTruthy()
})

it('a blocked code has no buttons', async () => {
  const row = await show({ approvalStatus: 'BLOCKED' })
  expect(row.getByText('Von Enunas gesperrt')).toBeTruthy()
  expect(row.queryAllByRole('button')).toEqual([])
})

it('shows what the server answered after the switch, not a guess', async () => {
  const row = await show({})
  vi.spyOn(discountsApi.brand, 'update').mockResolvedValue(code({ active: false, usedCount: 4 }))
  fireEvent.click(row.getByRole('button', { name: 'Deaktivieren' }))
  expect(await row.findByText('Inaktiv')).toBeTruthy()
  expect(row.getByText('4 / ∞')).toBeTruthy()
})

it('shows the text of the server when the switch is refused', async () => {
  const text = 'Deine Marke ist gesperrt. Produkte und Rabattcodes kannst du gerade nicht ändern.'
  const row = await show({})
  const alert = vi.spyOn(window, 'alert').mockReturnValue()
  vi.spyOn(discountsApi.brand, 'update').mockRejectedValue(new FetchError(409, text, text))
  fireEvent.click(row.getByRole('button', { name: 'Deaktivieren' }))
  await waitFor(() => expect(alert).toHaveBeenCalledWith(text))
  expect(row.getByText('Aktiv')).toBeTruthy()
})
