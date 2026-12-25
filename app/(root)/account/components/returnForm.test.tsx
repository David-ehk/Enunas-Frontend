import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { orderApi } from '@/lib/api'
import Bestellungen from './Bestellungen'

const auth = vi.hoisted(() => ({ user: { email: 'a@b.de', role: 'CUSTOMER' }, isLoading: false }))
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => auth }))

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
  Element.prototype.scrollIntoView = () => {}
  vi.spyOn(orderApi, 'getMyOrders').mockResolvedValue({ content: [{
    id: '1', orderNumber: 'ENU-1', status: 'DELIVERED', createdAt: '2026-12-20T10:00:00Z', currency: 'EUR',
    items: [{ id: '5', productName: 'Mantel', quantity: 1 }],
  }] } as never)
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

const openForm = async () => {
  render(<Bestellungen focusOrder="ENU-1" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Retoure einleiten' }))
}

// § 355 (1) BGB: the customer must know that sending this form is the withdrawal.
it('says that the return is a withdrawal, before it is sent', async () => {
  await openForm()
  expect(screen.getByText(/Damit widerrufst du den Kauf der gewählten Artikel/)).toBeTruthy()
})

it('names a way to get the postage back when a faulty item joins a return without the field', async () => {
  const HINT = /Fehlt dort das Feld für die Kosten, schreib uns an info@enunas\.com\./
  await openForm()
  expect(screen.queryByText(HINT)).toBeNull()
  fireEvent.change(screen.getByDisplayValue('Falsche Größe'), { target: { value: 'DEFECTIVE' } })
  expect(screen.getByText(HINT)).toBeTruthy()
})
