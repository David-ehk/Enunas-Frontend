import { describe, it, expect } from 'vitest'
import { saleUpdateValue, requiredTextPatch } from './productEdit'

describe('saleUpdateValue', () => {
  it('sends 0 for a cleared sale field, which is how the backend removes a sale', () => {
    expect(saleUpdateValue(null)).toBe(0)
  })

  it('sends the entered sale price unchanged', () => {
    expect(saleUpdateValue(49.9)).toBe(49.9)
  })
})

describe('requiredTextPatch', () => {
  const stored = { description: 'Alt', material: '', careInstructions: null }

  it('leaves out fields that were already empty, so other edits still save', () => {
    expect(requiredTextPatch({ description: 'Neu', material: '', careInstructions: ' ' }, stored))
      .toEqual({ patch: { description: 'Neu' }, emptied: [] })
  })

  it('names a filled field that was emptied', () => {
    expect(requiredTextPatch({ description: '  ', material: 'Wolle', careInstructions: '' }, stored))
      .toEqual({ patch: { material: 'Wolle' }, emptied: ['Beschreibung'] })
  })
})


describe('requiredTextPatch with a country of origin (admin form)', () => {
  const stored = { description: 'Alt', originCountry: 'Portugal' }

  it('leaves out an origin that was never set and names one that was emptied', () => {
    expect(requiredTextPatch({ description: 'Alt', originCountry: '' }, { description: 'Alt' }))
      .toEqual({ patch: { description: 'Alt' }, emptied: [] })
    expect(requiredTextPatch({ description: 'Alt', originCountry: ' ' }, stored))
      .toEqual({ patch: { description: 'Alt' }, emptied: ['Herkunftsland'] })
  })
})
