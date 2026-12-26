import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import PaymentAlerts from './PaymentAlerts'
import type { PaymentAlert } from '@/lib/api/modules/paymentAlertsApi'

afterEach(cleanup)

const alert = (over: Partial<PaymentAlert>): PaymentAlert => ({
  id: 1, orderId: 42, orderNumber: 'EN-42', type: 'CHARGEBACK', providerReference: 'chb_1', amount: 119,
  detectedAt: '2026-12-20T09:15:00', resolvedAt: null, resolvedByAdminEmail: null, resolutionNote: null, ...over,
})

it('says beside a booked chargeback that the brand already paid for it, and nowhere the opposite', () => {
  render(<PaymentAlerts alerts={[alert({ bookingStatus: 'BOOKED' })]} onResolved={vi.fn()} />)
  expect(screen.getByText(/Dem Guthaben der Marke bereits abgezogen/)).toBeTruthy()
  expect(screen.queryByText(/bucht nichts|unverändert|[Nn]icht gebucht/)).toBeNull()
})

it('does not say that money went back to the customer when a refund failed', () => {
  render(<PaymentAlerts alerts={[alert({ type: 'ITEM_REFUND_FAILED', bookingStatus: null })]} onResolved={vi.fn()} />)
  expect(screen.getByText(/Der Kunde hat das Geld nicht bekommen/)).toBeTruthy()
  expect(screen.queryByText(/zurückging|zurückgeflossen/)).toBeNull()
})

it('shows only the note of the backend when the result of a refund is unclear, so that nobody pays twice', () => {
  const note = 'Ergebnis unklar: Mollie hat auf die automatische Erstattung nicht geantwortet. Bitte zuerst in Mollie prüfen, ob das Geld schon zurückgegangen ist'
  render(<PaymentAlerts alerts={[alert({ type: 'ITEM_REFUND_FAILED', bookingStatus: null, bookingNote: note })]} onResolved={vi.fn()} />)
  expect(screen.getByText(note)).toBeTruthy()
  expect(screen.getByText('Erstattung unklar')).toBeTruthy()
  expect(screen.queryByText(/nicht bekommen|genau einmal erstatten|fehlgeschlagen, oder|^Erstattung fehlgeschlagen$/)).toBeNull()
})

const RELEASES = /Danach kann für diese Bestellung wieder Geld gesendet werden\. Nur schließen, wenn der Kunde nichts doppelt bekommt\./
const MOVES_NOTHING = /Bucht kein Geld um/

const openCloseForm = (type: string) => {
  render(<PaymentAlerts alerts={[alert({ type })]} onResolved={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: 'Als erledigt markieren' }))
}

it.each(['CHARGEBACK', 'EXTERNAL_REFUND'])('warns before closing a %s that refunds become possible again', type => {
  openCloseForm(type)
  expect(screen.getByText(RELEASES)).toBeTruthy()
  expect(screen.queryByText(MOVES_NOTHING)).toBeNull()
})

it('says for another type that closing only closes the alert', () => {
  openCloseForm('ITEM_REFUND_FAILED')
  expect(screen.getByText(MOVES_NOTHING)).toBeTruthy()
  expect(screen.queryByText(RELEASES)).toBeNull()
})
