import { useState } from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react'
import SettingsTab from './Settings'
import { brandApi } from '@/lib/api/modules/brandApi'
import type { ApiBrandPartner } from '@/types/api'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

const profile = (avgShippingDays: number) => ({ shippingCost: null, freeShippingThreshold: null, originCountry: null, avgShippingDays })
const initial = { id: '1', brandName: 'Acme', status: 'ACTIVE', description: 'alt', instagramHandle: 'acme', shippingProfile: profile(3) } as unknown as ApiBrandPartner

function Harness() {
  const [brand, setBrand] = useState(initial)
  return <SettingsTab brand={brand} onUpdate={setBrand} />
}

describe('saving one settings card', () => {
  it('keeps unsaved edits in the other cards', async () => {
    vi.spyOn(brandApi, 'updateMe').mockResolvedValue({ ...initial, shippingProfile: profile(5) })
    render(<Harness />)
    fireEvent.change(screen.getByDisplayValue('alt'), { target: { value: 'neuer Text' } })
    fireEvent.change(screen.getByLabelText(/Werktage/), { target: { value: '5' } })
    fireEvent.click(screen.getByLabelText(/Werktage/).parentElement!.querySelector('button')!)
    await screen.findByText('Gespeichert.')
    await new Promise(r => setTimeout(r, 50)) // let the [brand] effect run
    expect(screen.getByDisplayValue('neuer Text')).toBeTruthy()
  })

  it('shows the stored value of the saved card, as the server normalised it', async () => {
    // Server returns the description unchanged in value but trimmed from what was typed.
    vi.spyOn(brandApi, 'updateMe').mockResolvedValue({ ...initial })
    render(<Harness />)
    const description = screen.getByDisplayValue<HTMLTextAreaElement>('alt')
    fireEvent.change(description, { target: { value: 'alt  ' } })
    const card = screen.getByDisplayValue('acme').closest('.p-6')!
    fireEvent.click([...card.querySelectorAll('button')].find(b => b.textContent === 'Speichern')!)
    await waitFor(() => expect(description.value).toBe('alt'))
  })
})

describe('delivery days card', () => {
  it('shows the days from the shipping profile, before and after saving', async () => {
    vi.spyOn(brandApi, 'updateMe').mockResolvedValue({ ...initial, shippingProfile: profile(5) })
    render(<Harness />)
    const input = screen.getByLabelText<HTMLInputElement>(/Werktage/)
    expect(input.value).toBe('3')
    fireEvent.change(input, { target: { value: '05' } })
    fireEvent.click(input.parentElement!.querySelector('button')!)
    await screen.findByText('Gespeichert.')
    expect(input.value).toBe('5')
  })
})

describe('brand profile card', () => {
  it('shows the login email, which the server sends as userEmail', () => {
    render(<SettingsTab brand={{ ...initial, userEmail: 'login@acme.test' } as unknown as ApiBrandPartner} onUpdate={() => {}} />)
    expect(screen.getByText('login@acme.test')).toBeTruthy()
  })
})

describe('checks before saving', () => {
  const complete = { ...initial, returnStreet: 'Weg 1', returnPostalCode: '10115', returnCity: 'Berlin', returnCountry: 'DE', addressCountry: 'DE', sellerType: 'ENTITY' } as ApiBrandPartner
  const saveIn = (field: HTMLElement) =>
    fireEvent.click([...field.closest('.p-6')!.querySelectorAll('button')].find(b => b.textContent === 'Speichern')!)

  it('does not save a return address without its postcode', () => {
    const update = vi.spyOn(brandApi, 'updateMe').mockResolvedValue(complete)
    render(<SettingsTab brand={complete} onUpdate={() => {}} />)
    const postcode = screen.getByDisplayValue('10115')
    fireEvent.change(postcode, { target: { value: '' } })
    saveIn(postcode)
    expect(screen.getByText(/^Es fehlt: PLZ\./)).toBeTruthy()
    expect(update).not.toHaveBeenCalled()
  })

  it('does not save the register number 12 of a German company', () => {
    const update = vi.spyOn(brandApi, 'updateMe').mockResolvedValue(complete)
    render(<SettingsTab brand={complete} onUpdate={() => {}} />)
    const register = screen.getByLabelText('Handelsregisternummer')
    fireEvent.change(register, { target: { value: '12' } })
    saveIn(register)
    expect(screen.getByText(/z\. B\. HRB 12345/)).toBeTruthy()
    expect(update).not.toHaveBeenCalled()
  })
})

describe('emptying a stored number', () => {
  const stored = {
    ...initial, legalName: 'Acme GmbH', addressStreet: 'Weg 1', addressPostalCode: '8001', addressCity: 'Zürich', addressCountry: 'CH',
    taxNumber: '12/345/67890', vatId: 'CHE123456789', sellerType: 'ENTITY', businessRegistrationNumber: 'CHE-1.2.3',
  } as ApiBrandPartner

  it('sends the empty tax number and VAT id, because the server keeps a field that is left out', () => {
    const update = vi.spyOn(brandApi, 'updateMe').mockResolvedValue(stored)
    render(<SettingsTab brand={stored} onUpdate={() => {}} />)
    fireEvent.change(screen.getByDisplayValue('CHE123456789'), { target: { value: '' } })
    const taxNumber = screen.getByDisplayValue('12/345/67890')
    fireEvent.change(taxNumber, { target: { value: '' } })
    fireEvent.click([...taxNumber.closest('.p-6')!.querySelectorAll('button')].find(b => b.textContent === 'Speichern')!)
    // Only what changed: a field that was not touched must not overwrite the stored one.
    expect(update).toHaveBeenCalledWith({ taxNumber: '', vatId: '' })
  })
})

// ISS-0035: the country decides the commission VAT. The backend refuses a change by the brand with 409.
describe('the country of the company', () => {
  const card = () => within(screen.getByPlaceholderText('z. B. Muster GmbH').closest<HTMLElement>('.p-6')!)

  it('is text with the way to change it, not a choice', () => {
    render(<SettingsTab brand={{ ...initial, addressCountry: 'AT' } as ApiBrandPartner} onUpdate={() => {}} />)
    expect(card().getByText('Österreich')).toBeTruthy()
    expect(card().getByText('Dein Land kannst du nicht selbst ändern. Schreib uns dafür an info@enunas.com.')).toBeTruthy()
    expect(card().queryByRole('combobox')).toBeNull()
  })
})
