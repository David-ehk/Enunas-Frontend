import { useState } from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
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
