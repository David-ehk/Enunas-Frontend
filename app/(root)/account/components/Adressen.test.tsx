import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { addressApi } from '@/lib/api'
import type { ApiUserAddress } from '@/types/api'
import Adressen from './Adressen'

vi.mock('@/lib/googleMaps', () => ({ loadGooglePlaces: async () => false }))

const saved: ApiUserAddress = {
  id: 3, firstName: 'Zoe', lastName: 'Test', street: 'Hauptstraße', houseNumber: '5', postalCode: '10115', city: 'Berlin',
  country: 'DE', isDefault: true, createdAt: '', updatedAt: '',
}

beforeEach(() => { vi.spyOn(addressApi, 'getAll').mockResolvedValue([saved]) })
afterEach(() => { cleanup(); vi.restoreAllMocks() })

const button = (name: string) => screen.getByRole('button', { name })

it('shows the saved addresses, the same ones the checkout offers', async () => {
  render(<Adressen />)
  expect(await screen.findByText(/Hauptstraße 5/)).toBeTruthy()
})

it('says what is missing when an empty form is saved', async () => {
  const create = vi.spyOn(addressApi, 'create')
  render(<Adressen />)
  fireEvent.click(await screen.findByRole('button', { name: /Neue Adresse/ }))
  fireEvent.click(button('Speichern'))
  await waitFor(() => expect(document.getElementById('af-street')!.getAttribute('aria-invalid')).toBe('true'))
  expect(create).not.toHaveBeenCalled()
})

it('deletes an address in the address book after asking', async () => {
  const remove = vi.spyOn(addressApi, 'remove').mockImplementation(async () => {
    vi.mocked(addressApi.getAll).mockResolvedValue([]) // the backend no longer has it
  })
  render(<Adressen />)
  fireEvent.click(await screen.findByRole('button', { name: 'Löschen' }))
  expect(remove).not.toHaveBeenCalled()
  fireEvent.click(button('Ja, löschen'))
  await waitFor(() => expect(screen.queryByText(/Hauptstraße 5/)).toBeNull())
  expect(remove).toHaveBeenCalledWith(3)
})

it('keeps the address on the page when deleting fails', async () => {
  vi.spyOn(addressApi, 'remove').mockRejectedValue(new Error('offline'))
  render(<Adressen />)
  fireEvent.click(await screen.findByRole('button', { name: 'Löschen' }))
  fireEvent.click(button('Ja, löschen'))
  expect(await screen.findByText('Die Adresse konnte nicht gelöscht werden.')).toBeTruthy()
  expect(screen.getByText(/Hauptstraße 5/)).toBeTruthy()
})

it('takes the error away once the addresses could be loaded after all', async () => {
  vi.mocked(addressApi.getAll).mockRejectedValueOnce(new Error('offline'))
  vi.spyOn(addressApi, 'create').mockResolvedValue(saved)
  render(<Adressen />)
  expect(await screen.findByText('Deine Adressen konnten nicht geladen werden.')).toBeTruthy()
  fireEvent.click(button('+ Neue Adresse hinzufügen'))
  const values = { firstName: 'Zoe', lastName: 'Test', street: 'Hauptstraße', houseNumber: '5', postalCode: '10115', city: 'Berlin' }
  for (const [field, value] of Object.entries(values)) fireEvent.change(document.getElementById(`af-${field}`)!, { target: { value } })
  fireEvent.click(button('Speichern'))
  expect(await screen.findByText(/Hauptstraße 5/)).toBeTruthy()
  expect(screen.queryByText('Deine Adressen konnten nicht geladen werden.')).toBeNull()
})
