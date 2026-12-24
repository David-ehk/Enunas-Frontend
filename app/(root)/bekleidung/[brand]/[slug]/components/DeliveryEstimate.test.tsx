import { expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import DeliveryEstimate from './DeliveryEstimate'

const loaded = (deliveryDays: number | null) =>
  ({ kind: 'loaded', value: { cost: 5, freeShippingThreshold: null, deliveryDays } }) as const

it('names 2–7 working days only for a brand that has set no time', () => {
  render(<DeliveryEstimate profile={loaded(null)} onRetry={() => {}} />)
  expect(screen.getByText('Lieferzeit: 2–7 Werktage')).toBeTruthy()
})

it('names the expected day for a brand with its own time', () => {
  render(<DeliveryEstimate profile={loaded(40)} onRetry={() => {}} />)
  expect(screen.getByText(/Voraussichtlich bei dir:/)).toBeTruthy()
  expect(screen.queryByText(/2–7/)).toBeNull()
})

it('promises nothing while loading', () => {
  render(<DeliveryEstimate profile={{ kind: 'loading' }} onRetry={() => {}} />)
  expect(screen.queryByText(/2–7/)).toBeNull()
  expect(screen.getByText('Lieferzeit wird geladen …')).toBeTruthy()
})

it('offers a retry after a failure', () => {
  const onRetry = vi.fn()
  render(<DeliveryEstimate profile={{ kind: 'failed' }} onRetry={onRetry} />)
  expect(screen.queryByText(/2–7/)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Lieferzeit erneut laden' }))
  expect(onRetry).toHaveBeenCalledTimes(1)
})
