import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { adminApi, FetchError } from '@/lib/api'
import type { AdminBrand } from '@/types/api'
import BrandStammdatenEditor from './BrandStammdatenEditor'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

const brand = {
  id: '7', brandName: 'Acme', status: 'ACTIVE', legalName: 'Acme GmbH',
  addressStreet: 'Weg 1', addressPostalCode: '10115', addressCity: 'Berlin', addressCountry: 'DE',
} as unknown as AdminBrand

it.each([
  [409, 'Diese Marke wird gerade geändert. Bitte versuche es in einem Moment noch einmal.', /in einem Moment noch einmal/],
  [500, 'boom', /^Speichern fehlgeschlagen — Änderungen wurden nicht übernommen\.$/],
])('shows the reason of a refused save (%i)', async (status, serverMessage, shown) => {
  vi.spyOn(adminApi.brands, 'updateStammdaten').mockRejectedValue(new FetchError(status, serverMessage, serverMessage))
  render(<BrandStammdatenEditor brand={brand} onSaved={() => {}} onClose={() => {}} />)
  fireEvent.click(screen.getByRole('button', { name: 'Speichern' }))
  fireEvent.click(screen.getByRole('button', { name: 'Bestätigen & Speichern' }))
  expect(await screen.findByText(shown)).toBeTruthy()
})
