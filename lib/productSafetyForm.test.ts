import { describe, it, expect } from 'vitest'
import {
  safetyPatch,
  SAFETY_FIELD_LABELS,
  safetyFromBrand,
  safetyDefaultsStatus,
  companyAsManufacturer,
  EMPTY_SAFETY_FORM,
  type SafetyForm,
} from './productSafetyForm'

const empty: SafetyForm = {
  manufacturerName: '', manufacturerAddress: '', manufacturerEmail: '',
  euResponsibleName: '', euResponsibleAddress: '', euResponsibleEmail: '',
}

describe('safetyPatch', () => {
  it('sends an emptied field as empty string', () => {
    expect(safetyPatch(empty, { manufacturerName: 'A' })).toEqual({ manufacturerName: '' })
  })
  it('returns {} when nothing changed', () => {
    expect(safetyPatch({ ...empty, manufacturerName: 'A' }, { manufacturerName: 'A' })).toEqual({})
    expect(safetyPatch(empty, {})).toEqual({})
  })
  it('sends only changed fields, never null', () => {
    const p = safetyPatch({ ...empty, manufacturerEmail: 'a@b.de' }, {})
    expect(p).toEqual({ manufacturerEmail: 'a@b.de' })
    expect(Object.values(p)).not.toContain(null)
  })
  it('sends years as integer, omits when empty', () => {
    expect(safetyPatch({ ...empty, producerGuaranteeYears: '5' }, {})).toEqual({ producerGuaranteeYears: 5 })
    expect(safetyPatch({ ...empty, producerGuaranteeYears: '' }, {})).toEqual({})
  })
  it('includes safetyInformation when changed', () => {
    expect(safetyPatch({ ...empty, safetyInformation: 'Hinweis' }, {})).toEqual({ safetyInformation: 'Hinweis' })
  })
})

describe('labels', () => {
  it('has German label for email', () => {
    expect(SAFETY_FIELD_LABELS.manufacturerEmail).toBe('E-Mail des Herstellers')
  })
})

describe('safetyFromBrand', () => {
  it('copies contact fields and turns null/missing into empty strings', () => {
    const f = safetyFromBrand({ manufacturerName: 'ACME', manufacturerEmail: null })
    expect(f.manufacturerName).toBe('ACME')
    expect(f.manufacturerEmail).toBe('')
    expect(f.euResponsibleName).toBe('')
  })
  it('returns the empty form for null', () => {
    expect(safetyFromBrand(null)).toEqual(EMPTY_SAFETY_FORM)
  })
})

describe('safetyDefaultsStatus', () => {
  it('reads the backend verdict instead of re-deriving the rule', () => {
    expect(safetyDefaultsStatus({ missingSafetyDefaults: [] })).toBe('complete')
    expect(safetyDefaultsStatus({ missingSafetyDefaults: ['manufacturerEmail'] })).toBe('missing')
  })

  it('is unknown when the brand did not load or an older backend sends no verdict', () => {
    expect(safetyDefaultsStatus(null)).toBe('unknown')
    expect(safetyDefaultsStatus(undefined)).toBe('unknown')
    expect(safetyDefaultsStatus({})).toBe('unknown')
    expect(safetyDefaultsStatus({ missingSafetyDefaults: null })).toBe('unknown')
  })
})

describe('companyAsManufacturer', () => {
  const company = {
    legalName: 'Muster GmbH', addressStreet: 'Weg 1', addressPostalCode: '80331',
    addressCity: 'München', addressCountry: 'DE', contactEmail: 'kontakt@muster.de',
  }

  it('fills the manufacturer from the company data', () => {
    expect(companyAsManufacturer(company)).toEqual({
      manufacturerName: 'Muster GmbH',
      manufacturerAddress: 'Weg 1, 80331 München, Deutschland',
      manufacturerEmail: 'kontakt@muster.de',
    })
  })

  it('falls back to the account email', () => {
    expect(companyAsManufacturer({ ...company, contactEmail: '', email: 'login@muster.de' }).manufacturerEmail)
      .toBe('login@muster.de')
  })

  it('leaves out what is unknown, so typed values are not wiped', () => {
    expect(companyAsManufacturer({ legalName: 'Muster GmbH', addressStreet: 'Weg 1' }))
      .toEqual({ manufacturerName: 'Muster GmbH' })
    expect(companyAsManufacturer(null)).toEqual({})
  })
})
