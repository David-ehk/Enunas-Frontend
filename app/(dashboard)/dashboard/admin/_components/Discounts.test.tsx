import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import Discounts from './Discounts'
import { discountsApi, FetchError } from '@/lib/api'
import type { DiscountResponse } from '@/types/api'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

const figure = (label: string) => screen.getByText(label).parentElement!.textContent

it('shows no 0 for discount codes that could not be loaded', async () => {
  vi.spyOn(discountsApi.admin, 'list').mockRejectedValue(new Error('500'))
  render(<Discounts />)
  expect(await screen.findByText('Rabattcodes konnten nicht geladen werden.')).toBeTruthy()
  for (const label of ['Aktive Codes', 'Admin-Codes', 'Marken-Codes', 'Verwendungen']) {
    expect(figure(label)).toContain('nicht verfügbar')
    expect(figure(label)).not.toMatch(/0 gesamt/)
  }
  expect(screen.queryByText(/\(0\)/)).toBeNull()
  expect(screen.getByRole('heading', { name: /^Rabattcodes/ }).textContent).toBe('Rabattcodes')
})

const code = (over: Partial<DiscountResponse> = {}): DiscountResponse => ({
  id: 3, code: 'SALE7', type: 'BRAND', percent: 0.07, brandId: 5, brandName: 'Marke', validFrom: null, validUntil: null,
  maxUses: null, usedCount: 0, active: true, approvalStatus: 'WAITING', rejectionReason: null, version: 7,
  createdByUserId: 1, createdAt: '2026-12-01T10:00:00', updatedAt: '2026-12-01T10:00:00', ...over,
})

async function show(...codes: DiscountResponse[]) {
  const list = vi.spyOn(discountsApi.admin, 'list').mockResolvedValue(codes)
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  render(<Discounts />)
  const row = (await screen.findByText(codes[0].code)).closest('tr')!
  return { list, row }
}
const buttons = (row: HTMLElement) => within(row).getAllByRole('button').map(b => b.textContent)
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

it.each<[string, Partial<DiscountResponse>, string[]]>([
  ['waiting', { approvalStatus: 'WAITING' }, ['Freigeben', 'Ablehnen', 'Sperren']],
  ['approved', { approvalStatus: 'APPROVED' }, ['Sperren']],
  ['rejected', { approvalStatus: 'REJECTED' }, ['Freigeben', 'Sperren']],
  ['blocked', { approvalStatus: 'BLOCKED' }, ['Freigeben']],
  ['admin', { type: 'ADMIN', approvalStatus: 'APPROVED' }, ['Bearbeiten', 'Deaktivieren']],
])('offers only the steps that are possible for a code that is %s', async (_, over, expected) => {
  const { row } = await show(code(over))
  expect(buttons(row)).toEqual(expected)
})

it('approves the version that the admin sees and shows the answer', async () => {
  const { row } = await show(code())
  const approve = vi.spyOn(discountsApi.admin, 'approve').mockResolvedValue(code({ approvalStatus: 'APPROVED', version: 8 }))
  press('Freigeben')
  await waitFor(() => expect(within(row).getByText('Aktiv')).toBeTruthy())
  expect(approve).toHaveBeenCalledWith(3, 7)
})

it('blocks an approved code after a question', async () => {
  const { row } = await show(code({ approvalStatus: 'APPROVED' }))
  const block = vi.spyOn(discountsApi.admin, 'block').mockResolvedValue(code({ approvalStatus: 'BLOCKED' }))
  vi.mocked(window.confirm).mockReturnValueOnce(false)
  press('Sperren')
  expect(block).not.toHaveBeenCalled()
  press('Sperren')
  await waitFor(() => expect(within(row).getByText('Von Enunas gesperrt')).toBeTruthy())
  expect(block).toHaveBeenCalledWith(3)
})

it('rejects only with a reason, and shows it', async () => {
  const { row } = await show(code())
  const reject = vi.spyOn(discountsApi.admin, 'reject').mockResolvedValue(code({ approvalStatus: 'REJECTED', rejectionReason: 'Zu hoch' }))
  press('Ablehnen')
  press('Code ablehnen')
  expect(screen.getByText('Bitte einen Grund angeben.')).toBeTruthy()
  // The backend refuses < and > with an English text.
  fireEvent.change(screen.getByLabelText('Grund'), { target: { value: 'Bitte < 10 %' } })
  press('Code ablehnen')
  expect(screen.getByText('Bitte ohne die Zeichen < und > schreiben.')).toBeTruthy()
  expect(reject).not.toHaveBeenCalled()
  fireEvent.change(screen.getByLabelText('Grund'), { target: { value: ' Zu hoch ' } })
  press('Code ablehnen')
  expect(await within(row).findByText('Grund: Zu hoch')).toBeTruthy()
  expect(reject).toHaveBeenCalledWith(3, 7, 'Zu hoch')
  expect(screen.queryByLabelText('Grund')).toBeNull()
})

const SUSPENDED = 'Die Marke ist gesperrt. Gib zuerst die Marke wieder frei, dann entscheide über den Code.'

it.each(['approve', 'reject'] as const)('shows the text of the server when it refuses to %s, and loads the list again', async (action) => {
  const { list } = await show(code())
  const alert = vi.spyOn(window, 'alert').mockReturnValue()
  vi.spyOn(discountsApi.admin, action).mockRejectedValue(new FetchError(409, SUSPENDED, SUSPENDED))
  if (action === 'approve') press('Freigeben')
  else {
    press('Ablehnen')
    fireEvent.change(screen.getByLabelText('Grund'), { target: { value: 'Zu hoch' } })
    press('Code ablehnen')
  }
  await waitFor(() => expect(list).toHaveBeenCalledTimes(2))
  expect(alert).toHaveBeenCalledWith(SUSPENDED)
})

it('keeps the typed reason when there was no answer', async () => {
  const { list } = await show(code())
  const alert = vi.spyOn(window, 'alert').mockReturnValue()
  vi.spyOn(discountsApi.admin, 'reject').mockRejectedValue(new TypeError('Failed to fetch'))
  press('Ablehnen')
  fireEvent.change(screen.getByLabelText('Grund'), { target: { value: 'Zu hoch' } })
  press('Code ablehnen')
  await waitFor(() => expect(alert).toHaveBeenCalledWith('Keine Antwort vom Server. Bitte lade die Seite neu und prüfe den Code.'))
  expect(screen.getByLabelText<HTMLTextAreaElement>('Grund').value).toBe('Zu hoch')
  expect(list).toHaveBeenCalledTimes(1)
})

it('counts and filters by what works, not by the switch of the brand', async () => {
  await show(code(), code({ id: 4, code: 'GUT5', approvalStatus: 'APPROVED' }), code({ id: 5, code: 'NEIN5', approvalStatus: 'REJECTED' }))
  expect(figure('Aktive Codes')).toContain('1')
  const filter = screen.getByRole('combobox')
  const shown = () => ['SALE7', 'GUT5', 'NEIN5'].filter(c => screen.queryByText(c))
  fireEvent.change(filter, { target: { value: 'Aktiv' } })
  expect(shown()).toEqual(['GUT5'])
  fireEvent.change(filter, { target: { value: 'Wartet auf Freigabe' } })
  expect(shown()).toEqual(['SALE7'])
  fireEvent.change(filter, { target: { value: 'Abgelehnt' } })
  expect(shown()).toEqual(['NEIN5'])
})
