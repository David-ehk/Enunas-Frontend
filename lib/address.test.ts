import { describe, it, expect } from 'vitest'
import { describeAddress, matchHouseNumber } from './address'

const at = (mainText: string, secondaryText: string) => ({ mainText, secondaryText })
const SCHOENEBERG = 'Berlin-Bezirk Tempelhof-Schöneberg, Deutschland'
const PANKOW = 'Berlin-Bezirk Pankow, Deutschland'

describe('matchHouseNumber', () => {
  it('takes the address in the district the customer picked', () => {
    const list = [at('Hauptstraße 5', PANKOW), at('Hauptstraße 5', SCHOENEBERG)]
    expect(matchHouseNumber(list, { street: 'Hauptstraße', houseNumber: '5', city: 'Berlin', area: SCHOENEBERG })).toEqual({ kind: 'match', index: 1 })
  })

  it('lets the customer choose when the street exists several times or in another district', () => {
    const list = [at('Hauptstraße 5', PANKOW), at('Hauptstraße 5', SCHOENEBERG)]
    expect(matchHouseNumber(list, { street: 'Hauptstraße', houseNumber: '5', city: 'Berlin' })).toEqual({ kind: 'choose', indexes: [0, 1] })
    expect(matchHouseNumber([list[0]], { street: 'Hauptstraße', houseNumber: '5', city: 'Berlin', area: SCHOENEBERG })).toEqual({ kind: 'choose', indexes: [0] })
  })

  it('treats Strasse, Str. and Straße as the same street but not a similar name', () => {
    const list = [at('Zeilweg 10', 'Frankfurt am Main, Deutschland'), at('Leopoldstraße 50', 'München, Deutschland')]
    for (const street of ['Leopoldstrasse', 'Leopoldstr.', 'leopoldstraße']) {
      expect(matchHouseNumber(list, { street, houseNumber: '50', city: 'München' })).toEqual({ kind: 'match', index: 1 })
    }
    expect(matchHouseNumber(list, { street: 'Zeil', houseNumber: '10', city: 'Frankfurt' })).toEqual({ kind: 'none' })
  })

  it('prefers the exact number, and accepts the building when only the letter is unknown', () => {
    const area = 'München, Deutschland'
    const input = { street: 'Leopoldstraße', houseNumber: '50 A', city: 'München', area }
    expect(matchHouseNumber([at('Leopoldstraße 50', area), at('Leopoldstraße 50a', area)], input)).toEqual({ kind: 'match', index: 1 })
    expect(matchHouseNumber([at('Leopoldstraße 50', area)], input)).toEqual({ kind: 'match', index: 0 })
    expect(matchHouseNumber([at('Leopoldstraße 5', area)], input)).toEqual({ kind: 'none' })
  })

  it('never decides alone when neither city nor PLZ is known', () => {
    expect(matchHouseNumber([at('Leopoldstraße 50', 'Hof, Deutschland')], { street: 'Leopoldstraße', houseNumber: '50' })).toEqual({ kind: 'choose', indexes: [0] })
  })
})

describe('describeAddress', () => {
  const full = { street: 'Leopoldstraße', houseNumber: '50', postalCode: '80802', city: 'München' }

  it('confirms only what Google found and the form still shows', () => {
    expect(describeAddress(full, full)).toEqual({ text: 'Übernommen: Leopoldstraße 50, 80802 München', complete: true })
    expect(describeAddress({ ...full, postalCode: '10115' }, full)).toEqual({ text: 'Leopoldstraße 50, 10115 München — bitte PLZ prüfen', complete: false })
  })

  it('asks for the next missing part', () => {
    const street = { street: 'Leopoldstraße', city: 'München' }
    expect(describeAddress({ ...full, houseNumber: '', postalCode: '' }, street).text).toBe('Leopoldstraße, München — bitte Hausnummer ergänzen')
    expect(describeAddress({ ...full, postalCode: '' }, street).text).toBe('Leopoldstraße 50, München — bitte PLZ ergänzen')
  })

  it('does not confirm a house number Google does not know', () => {
    expect(describeAddress({ ...full, houseNumber: '9999' }, { street: 'Leopoldstraße', city: 'München' }))
      .toEqual({ text: 'Leopoldstraße 9999, 80802 München — bitte Hausnummer und PLZ prüfen', complete: false })
  })
})
