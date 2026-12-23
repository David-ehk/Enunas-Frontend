import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import CheckoutAddressForm from './CheckoutAddressForm'

vi.mock('@/lib/googleMaps', () => ({ loadGooglePlaces: async () => true }))

const component = (type: string, longText: string) => ({ types: [type], longText, shortText: type === 'country' ? 'DE' : longText })
const suggestion = (main: string, area: string, parts: Record<string, string>) => ({
  placePrediction: {
    text: { text: `${main}, ${area}` },
    mainText: { text: main, matches: [] },
    secondaryText: { text: area },
    toPlace: () => ({
      fetchFields: async () => {
        await detailsReady
        return { place: { addressComponents: Object.entries(parts).map(([t, v]) => component(t, v)) } }
      },
    }),
  },
})

const MUNICH = 'München-Schwabing-Freimann, Deutschland'
const street = suggestion('Leopoldstraße', MUNICH, { route: 'Leopoldstraße', locality: 'München', country: 'Deutschland' })
const house50 = suggestion('Leopoldstraße 50', MUNICH, { street_number: '50', route: 'Leopoldstraße', locality: 'München', postal_code: '80802', country: 'Deutschland' })
const house50Hof = suggestion('Leopoldstraße 50', 'Hof, Deutschland', { street_number: '50', route: 'Leopoldstraße', locality: 'Hof', postal_code: '95030', country: 'Deutschland' })

let detailsReady: Promise<void> = Promise.resolve()
const google = (input: string) => {
  if (!/\d/.test(input)) return [street]
  if (!/ 50\b/.test(input)) return []
  return input.includes('München') ? [house50] : [house50, house50Hof]
}

beforeEach(() => {
  vi.stubGlobal('google', { maps: { places: {
    AutocompleteSessionToken: class {},
    AutocompleteSuggestion: { fetchAutocompleteSuggestions: async ({ input }: { input: string }) => ({ suggestions: google(input) }) },
  } } })
})
afterEach(() => { cleanup(); detailsReady = Promise.resolve(); vi.unstubAllGlobals() })

const field = (id: string) => document.getElementById(id) as HTMLInputElement
const open = () => {
  render(<CheckoutAddressForm mode="new" submitLabel="Adresse verwenden" onSubmit={vi.fn()} />)
  return userEvent.setup()
}
const pickStreet = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.type(field('af-street'), 'Leopoldstrasse')
  await user.click(await screen.findByRole('button', { name: /Leopoldstraße/ }))
  await screen.findByText('Leopoldstraße, München — bitte Hausnummer ergänzen')
}

describe('house number typed in its own field', () => {
  it('fills the PLZ and confirms the address after a street was picked', async () => {
    const user = open()
    await pickStreet(user)
    await user.type(field('af-houseNumber'), '50')
    await user.tab()
    expect(await screen.findByText('Übernommen: Leopoldstraße 50, 80802 München')).toBeTruthy()
    expect(field('af-postalCode').value).toBe('80802')
  })

  it('offers exact addresses when no street was picked', async () => {
    const user = open()
    await user.type(field('af-street'), 'Leopoldstrasse')
    await user.type(field('af-houseNumber'), '50')
    await user.click(await screen.findByRole('button', { name: /Leopoldstraße 50.*Hof/ }))
    expect(await screen.findByText('Übernommen: Leopoldstraße 50, 95030 Hof')).toBeTruthy()
    expect(field('af-street').value).toBe('Leopoldstraße')
  })

  it('asks to check an unknown number and keeps a PLZ the customer typed', async () => {
    const user = open()
    await pickStreet(user)
    await user.type(field('af-houseNumber'), '9999')
    await screen.findByText('Leopoldstraße 9999, München — bitte PLZ ergänzen')
    await user.type(field('af-postalCode'), '80333')
    expect(screen.getByText('Leopoldstraße 9999, 80333 München — bitte Hausnummer und PLZ prüfen')).toBeTruthy()

    await user.clear(field('af-houseNumber'))
    await user.type(field('af-houseNumber'), '50')
    expect(await screen.findByText('Leopoldstraße 50, 80333 München — bitte PLZ prüfen')).toBeTruthy()
    expect(field('af-postalCode').value).toBe('80333')
  })

  it('does not overwrite a PLZ typed while Google is still answering', async () => {
    const user = open()
    await pickStreet(user)
    let answer = () => {}
    detailsReady = new Promise((resolve) => { answer = resolve })
    await user.type(field('af-houseNumber'), '50')
    await new Promise((r) => setTimeout(r, 600)) // the lookup has started
    await user.type(field('af-postalCode'), '80333')
    answer()
    expect(await screen.findByText('Leopoldstraße 50, 80333 München — bitte PLZ prüfen')).toBeTruthy()
    expect(field('af-postalCode').value).toBe('80333')
  })
})

describe('street and house number typed together', () => {
  const note = /Straße und Hausnummer zusammen eingeben/

  it('tells the customer to do so until an address is taken', async () => {
    const user = open()
    expect(screen.getByText(note)).toBeTruthy()
    await user.type(field('af-street'), 'Leopoldstraße 50')
    await user.click(await screen.findByRole('button', { name: /Leopoldstraße 50.*München/ }))
    expect(await screen.findByText('Übernommen: Leopoldstraße 50, 80802 München')).toBeTruthy()
    expect(screen.queryByText(note)).toBeNull()
  })

  it('moves the number into its own field and offers addresses when no suggestion was picked', async () => {
    const user = open()
    await user.type(field('af-street'), 'Leopoldstrasse 50')
    await user.tab()
    expect(field('af-street').value).toBe('Leopoldstrasse')
    expect(field('af-houseNumber').value).toBe('50')
    await user.click(await screen.findByRole('button', { name: /Leopoldstraße 50.*München/ }))
    expect(await screen.findByText('Übernommen: Leopoldstraße 50, 80802 München')).toBeTruthy()
  })

  it('leaves the street alone when a house number is already there or the number is its name', async () => {
    const user = open()
    await user.type(field('af-street'), 'Straße 12')
    await user.tab()
    expect(field('af-street').value).toBe('Straße 12')
    await user.type(field('af-houseNumber'), '7')
    await user.clear(field('af-street'))
    await user.type(field('af-street'), 'Leopoldstraße 50')
    await user.tab()
    expect(field('af-street').value).toBe('Leopoldstraße 50')
    expect(field('af-houseNumber').value).toBe('7')
  })
})
