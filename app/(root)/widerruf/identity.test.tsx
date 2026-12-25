import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { FetchError } from '@/lib/api'
import WiderrufPage from './page'

const mocks = vi.hoisted(() => ({ lookup: vi.fn(), submit: vi.fn() }))

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams('order=ENU-1') }))
vi.mock('@/lib/api/modules/withdrawalApi', async (load) => ({ ...(await load<object>()), withdrawalApi: { lookup: mocks.lookup, submit: mocks.submit } }))
vi.mock('@/app/Homepage/components/navbar', () => ({ default: () => null }))
vi.mock('@/app/Homepage/components/footer', () => ({ default: () => null }))

const lookup = {
  orderNumber: 'ENU-1',
  items: [{
    itemId: 1, productName: 'Mantel', brandId: 1, brandName: 'B', size: 'M', color: null, quantity: 1, status: 'DELIVERED',
    deadline: null, withdrawable: true, reasonNotWithdrawable: null, notShippedConfirmed: false, returnStatus: null,
  }],
}

async function openSummary() {
  render(<WiderrufPage />)
  fireEvent.change(screen.getByLabelText('E-Mail'), { target: { value: 'a@b.de' } })
  fireEvent.click(screen.getByRole('button', { name: 'Bestellung suchen' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Weiter' }))
}

beforeEach(() => { localStorage.clear(); mocks.lookup.mockReset() })

// § 356a (2) BGB: the customer confirms name, contract and the address for the receipt.
describe('what the customer confirms', () => {
  it('shows name, order number and e-mail', async () => {
    mocks.lookup.mockResolvedValue({ ...lookup, customerName: 'Mia Beispiel' })
    await openSummary()
    expect(screen.getByText('Mia Beispiel')).toBeTruthy()
    expect(screen.getByText('ENU-1')).toBeTruthy()
    expect(screen.getByText('a@b.de')).toBeTruthy()
  })

  it('leaves the name out while the backend does not send it', async () => {
    mocks.lookup.mockResolvedValue(lookup)
    await openSummary()
    expect(screen.queryByText('Name')).toBeNull()
    expect(screen.getByText('a@b.de')).toBeTruthy()
  })
})

it('tells a customer who paid another way to withdraw when the submit is refused', async () => {
  mocks.lookup.mockResolvedValue(lookup)
  mocks.submit.mockRejectedValue(new FetchError(409, 'x', 'Return RET-1 for B is already being processed'))
  await openSummary()
  fireEvent.click(screen.getByRole('button', { name: 'Widerruf bestätigen' }))
  const alert = await screen.findByRole('alert')
  expect(alert.textContent).toContain('Schreib uns bitte an info@enunas.com, welche Artikel du widerrufst.')
  expect(alert.textContent).not.toContain('bezahlt')
})
