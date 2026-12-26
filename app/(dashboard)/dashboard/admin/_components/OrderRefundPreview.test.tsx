import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { adminReturnsApi } from '@/lib/api/modules/adminReturnsApi'
import type { RefundPreview } from '@/types/api'
import OrderRefundPreview from './OrderRefundPreview'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

const entry = (over: Partial<RefundPreview>): RefundPreview => ({
  returnNumber: 'RET-1', returnStatus: 'RECEIVED', refundState: null, brandId: 7, brandName: 'Marke 7',
  lines: [], itemsAmount: 0, shippingAmount: 0, total: 0, stored: false, ...over,
})

it('counts a failed refund as still to refund and never calls it refunded', async () => {
  const failed = entry({ stored: true, refundState: 'FAILED', total: 50 })
  vi.spyOn(adminReturnsApi, 'getOrderRefundPreview').mockResolvedValue({
    orderId: 1, orderNumber: 'EN-1', total: 170,
    returns: [failed, entry({ returnNumber: 'RET-2', stored: true, refundState: 'PENDING', total: 100 }), entry({ returnNumber: 'RET-3', total: 20 })],
  })
  vi.spyOn(adminReturnsApi, 'getRefundPreview').mockResolvedValue(failed)
  render(<OrderRefundPreview orderId="1" onOrderUpdated={vi.fn()} />)

  expect((await screen.findByText('Noch zu erstatten')).parentElement!.textContent).toMatch(/70,00/)
  expect(screen.getAllByText('Fehlgeschlagen, noch nicht erstattet')).toHaveLength(1)
  // Only the refund that is on its way.
  expect(screen.getAllByText('Erstattet / freigegeben')).toHaveLength(1)

  fireEvent.click(screen.getByRole('button', { name: 'Erneut senden' }))
  const dialog = (await screen.findByText('Erstattung erneut senden')).closest<HTMLElement>('.fixed')!
  expect(await within(dialog).findByText('Fehlgeschlagen, noch nicht erstattet')).toBeTruthy()
})
