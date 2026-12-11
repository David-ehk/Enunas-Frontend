import { describe, it, expect } from 'vitest'
import { FetchError } from '@/lib/api'
import { validationField, parseMissingSafety, safetyServerError } from './safetyServerErrors'

describe('validationField', () => {
  it('strips operators prefix', () => {
    expect(validationField('operators.manufacturerEmail: must be a well-formed email address')).toBe('manufacturerEmail')
  })
  it('handles unprefixed fields', () => {
    expect(validationField('safetyInformation: size must be between 0 and 4000')).toBe('safetyInformation')
  })
  it('returns null for other messages', () => {
    expect(validationField('Something broke')).toBeNull()
  })
})

describe('parseMissingSafety', () => {
  it('parses field names after the colon', () => {
    expect(parseMissingSafety('Produktsicherheitsangaben unvollständig: manufacturerName, manufacturerAddress'))
      .toEqual(['manufacturerName', 'manufacturerAddress'])
  })
  it('returns [] for other messages', () => {
    expect(parseMissingSafety('Conflict')).toEqual([])
  })
})

describe('safetyServerError', () => {
  it('maps a 400 naming a safety field to a field error and banner', () => {
    const r = safetyServerError(new FetchError(400, 'Bad', 'operators.manufacturerEmail: must be a well-formed email address'))
    expect(r).toEqual({ fieldErrors: { manufacturerEmail: 'Ungültiger Wert. Bitte prüfen.' }, banner: 'Bitte die Produktsicherheit prüfen.' })
  })
  it('returns null for a 400 without a known field', () => {
    expect(safetyServerError(new FetchError(400, 'Bad', 'constructor: nope'))).toBeNull()
  })
  it('returns null for non-400 and non-FetchError', () => {
    expect(safetyServerError(new FetchError(500, 'x', 'manufacturerName: y'))).toBeNull()
    expect(safetyServerError(new Error('x'))).toBeNull()
  })
})
