import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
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
