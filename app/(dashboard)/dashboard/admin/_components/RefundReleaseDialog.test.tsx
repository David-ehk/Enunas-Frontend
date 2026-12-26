import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { FetchError } from '@/lib/api/fetcher'
import { adminReturnsApi } from '@/lib/api/modules/adminReturnsApi'
import RefundReleaseDialog from './RefundReleaseDialog'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('can be closed but not sent when the preview could not be loaded', async () => {
  vi.spyOn(adminReturnsApi, 'getRefundPreview').mockRejectedValue(new Error('500'))
  const onClose = vi.fn()
  render(<RefundReleaseDialog returnNumber="R-1" mode="release" onClose={onClose} onDone={vi.fn()} />)
  await screen.findByText('Vorschau konnte nicht geladen werden.')
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Erstatten' }).disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }))
  expect(onClose).toHaveBeenCalledTimes(1)
})

it('shows the whole reason when the server blocks a refund because of an open payment alert', async () => {
  const blocked = 'Für diese Bestellung ist schon Geld zurückgegangen, das noch nicht geklärt ist. Es wurde nichts erstattet. Bitte zuerst unter „Zahlungswarnungen“ klären'
  vi.spyOn(adminReturnsApi, 'getRefundPreview').mockResolvedValue({
    returnNumber: 'R-1', returnStatus: 'RECEIVED', refundState: null, brandId: 7, brandName: 'Acme',
    lines: [], itemsAmount: 20, shippingAmount: 0, total: 20, stored: false,
  })
  vi.spyOn(adminReturnsApi, 'releaseRefund').mockRejectedValue(new FetchError(409, blocked, blocked))
  render(<RefundReleaseDialog returnNumber="R-1" mode="release" onClose={vi.fn()} onDone={vi.fn()} />)
  fireEvent.click(await screen.findByRole('button', { name: /20,00.*erstatten/ }))
  expect(await screen.findByText(blocked, { exact: false })).toBeTruthy()
})
