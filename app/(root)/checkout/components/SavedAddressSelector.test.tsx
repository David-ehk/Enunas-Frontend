import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { addressApi } from '@/lib/api'
import SavedAddressSelector from './SavedAddressSelector'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('shows the saved addresses right after a login on the checkout page', async () => {
  vi.spyOn(addressApi, 'getAll').mockResolvedValue([
    { id: 3, firstName: 'Mia', lastName: 'Beispiel', street: 'Weg', houseNumber: '1', postalCode: '10115', city: 'Berlin', country: 'DE', isDefault: true },
  ] as Awaited<ReturnType<typeof addressApi.getAll>>)
  const onChange = vi.fn()
  const view = render(<SavedAddressSelector isAuthenticated={false} onChange={onChange} />)
  expect(screen.getByRole('button', { name: 'Adresse verwenden' })).toBeTruthy()
  view.rerender(<SavedAddressSelector isAuthenticated onChange={onChange} />)
  expect(await screen.findByRole('radiogroup', { name: 'Lieferadresse auswählen' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Adresse verwenden' })).toBeNull()
  expect(onChange).toHaveBeenLastCalledWith({ mode: 'saved', id: 3 })
})
