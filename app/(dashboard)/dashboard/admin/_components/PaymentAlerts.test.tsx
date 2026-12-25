import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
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
