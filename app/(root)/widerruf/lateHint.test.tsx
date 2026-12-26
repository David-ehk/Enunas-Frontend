import { beforeEach, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { FetchError } from '@/lib/api'
import type { WithdrawalLookupItem } from '@/lib/api/modules/withdrawalApi'
import WiderrufPage from './page'

const mocks = vi.hoisted(() => ({ lookup: vi.fn(), submit: vi.fn() }))

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams('order=ENU-1') }))
vi.mock('@/lib/api/modules/withdrawalApi', async (load) => ({ ...(await load<object>()), withdrawalApi: { lookup: mocks.lookup, submit: mocks.submit } }))
vi.mock('@/app/Homepage/components/navbar', () => ({ default: () => null }))
vi.mock('@/app/Homepage/components/footer', () => ({ default: () => null }))

const HINT = 'Ist die Frist für einen Artikel abgelaufen und du möchtest ihn trotzdem zurückgeben? Oder stimmt das Datum nicht? Schreib uns an info@enunas.com, welche Artikel du meinst.'

const open: WithdrawalLookupItem = {
  itemId: 1, productName: 'Mantel', brandId: 1, brandName: 'B', size: 'M', color: null, quantity: 1, status: 'DELIVERED',
  deadline: '2026-12-31', withdrawable: true, reasonNotWithdrawable: null, notShippedConfirmed: false, returnStatus: null,
}
const late: WithdrawalLookupItem = {
  ...open, itemId: 2, productName: 'Schal', deadline: '2026-12-01', withdrawable: false, reasonNotWithdrawable: 'DEADLINE_PASSED',
}

async function openItems(items: WithdrawalLookupItem[]) {
  mocks.lookup.mockResolvedValue({ orderNumber: 'ENU-1', items })
  render(<WiderrufPage />)
  fireEvent.change(screen.getByLabelText('E-Mail'), { target: { value: 'a@b.de' } })
  fireEvent.click(screen.getByRole('button', { name: 'Bestellung suchen' }))
  return screen.findByRole('button', { name: 'Weiter' })
}

beforeEach(() => { localStorage.clear(); mocks.lookup.mockReset(); mocks.submit.mockReset() })

// The backend does not store a late withdrawal, so the page has to name another way.
it('names our mail address when the deadline of an item has passed', async () => {
  await openItems([open, late])
  expect(screen.getByText(HINT)).toBeTruthy()
})

it('says nothing about it when no item is late', async () => {
  await openItems([open, { ...late, reasonNotWithdrawable: 'CANCELLED' }])
  expect(screen.queryByText(HINT)).toBeNull()
})

it('names it too when the deadline passes between the lookup and the submit', async () => {
  mocks.submit.mockRejectedValue(new FetchError(409, 'x', 'Mindestens ein Artikel kann nicht widerrufen werden.', undefined, undefined, {
    items: [{ itemId: 1, reasonNotWithdrawable: 'DEADLINE_PASSED' }],
  }))
  fireEvent.click(await openItems([open]))
  fireEvent.click(screen.getByRole('button', { name: 'Widerruf bestätigen' }))
  expect(await screen.findByText(HINT)).toBeTruthy()
})
