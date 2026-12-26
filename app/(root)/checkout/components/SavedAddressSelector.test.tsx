import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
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
  await waitFor(() => expect(onChange).toHaveBeenLastCalledWith({ mode: 'saved', id: 3 }))
})

const savedAddress = { id: 3, firstName: 'Mia', lastName: 'Beispiel', street: 'Weg', houseNumber: '1', postalCode: '10115', city: 'Berlin', country: 'DE', isDefault: true }
const typed = { 'af-firstName': 'Omar', 'af-lastName': 'Gast', 'af-street': 'Allee', 'af-houseNumber': '9', 'af-postalCode': '80331', 'af-city': 'München' }
const field = (id: string) => document.getElementById(id) as HTMLInputElement

function guestTypes() {
  vi.spyOn(addressApi, 'getAll').mockResolvedValue([savedAddress] as Awaited<ReturnType<typeof addressApi.getAll>>)
  vi.spyOn(addressApi, 'create').mockRejectedValue(new Error('401'))
  const onChange = vi.fn()
  const view = render(<SavedAddressSelector isAuthenticated={false} onChange={onChange} />)
  for (const [id, value] of Object.entries(typed)) fireEvent.change(field(id), { target: { value } })
  return { onChange, logIn: () => view.rerender(<SavedAddressSelector isAuthenticated onChange={onChange} />) }
}

it('keeps the address a guest has chosen after a login, and only offers the saved ones', async () => {
  const { onChange, logIn } = guestTypes()
  fireEvent.click(screen.getByRole('button', { name: 'Adresse verwenden' }))
  logIn()
  const offer = await screen.findByRole('button', { name: 'Andere Adresse verwenden' })
  expect(screen.getByText(/Allee 9/)).toBeTruthy()
  expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ mode: 'new', address: expect.objectContaining({ street: 'Allee' }) }))
  expect(onChange).not.toHaveBeenCalledWith({ mode: 'saved', id: 3 })
  fireEvent.click(offer)
  fireEvent.click(screen.getByRole('radio'))
  expect(onChange).toHaveBeenLastCalledWith({ mode: 'saved', id: 3 })
})

it('keeps an address that was typed but not confirmed before the login, and only offers the saved ones', async () => {
  const { onChange, logIn } = guestTypes()
  logIn()
  const offer = await screen.findByRole('button', { name: 'Gespeicherte Adresse wählen' })
  expect(field('af-street').value).toBe('Allee')
  expect(onChange).toHaveBeenLastCalledWith(null)
  fireEvent.click(offer)
  expect(screen.getByRole('radio').getAttribute('aria-checked')).toBe('false')
})
