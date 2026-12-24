import { describe, it, expect } from 'vitest'
import { vatIdError, postalCodeError, normalizeSocialHandle, normalizeVatId, parseMissingIdentity, splitMissingIdentity, identityErrors, identityPatch, identityServerErrors, EMPTY_IDENTITY, IDENTITY_REQUIRED, parseFreeShippingThreshold } from './brandSettingsValidation'

// Brand settings, production E2E run 30 Sep 2026: VAT id "DE12" and return postcode "ABC" were
// saved (200), and typing a handle the way the field's own placeholder shows ("@marke") got a 400.
describe('vatIdError', () => {
  it('accepts an empty value (the field is optional)', () => {
    expect(vatIdError('')).toBeNull()
  })

  it('accepts a German VAT id: DE + 9 digits, spaces tolerated', () => {
    expect(vatIdError('DE123456789')).toBeNull()
    expect(vatIdError('de 123 456 789')).toBeNull()
  })

  it('rejects a truncated German VAT id', () => {
    expect(vatIdError('DE12')).not.toBeNull()
  })

  it('accepts other EU formats and rejects values without a country prefix', () => {
    expect(vatIdError('ATU12345678')).toBeNull()
    expect(vatIdError('123456789')).not.toBeNull()
  })
})

describe('postalCodeError', () => {
  it('requires five digits for Germany', () => {
    expect(postalCodeError('80331', 'DE')).toBeNull()
    expect(postalCodeError('ABC', 'DE')).not.toBeNull()
    expect(postalCodeError('8033', 'DE')).not.toBeNull()
  })

  it('is lenient but not empty-of-digits for other countries', () => {
    expect(postalCodeError('1010', 'AT')).toBeNull()
    expect(postalCodeError('SW1A 1AA', 'GB')).toBeNull()
    expect(postalCodeError('!!', 'AT')).not.toBeNull()
  })
})

describe('normalizeSocialHandle', () => {
  it('strips a leading @ and surrounding spaces', () => {
    expect(normalizeSocialHandle(' @marke ')).toBe('marke')
    expect(normalizeSocialHandle('marke')).toBe('marke')
    expect(normalizeSocialHandle('')).toBe('')
  })
})

// One normalisation for both the check and the save. The first Settings version stripped the
// letter "s" instead of whitespace (/s+/), which would mangle e.g. a Swedish "SE…" id.
describe('normalizeVatId', () => {
  it('removes whitespace and uppercases, leaving letters intact', () => {
    expect(normalizeVatId(' de 123 456 789 ')).toBe('DE123456789')
    expect(normalizeVatId('se556677889901')).toBe('SE556677889901')
  })
})

// ISS-0023/0024: seller identity for the tax report. Optional today; the backend flag
// app.tax.seller-identity-required switches the 400 on, IDENTITY_REQUIRED the UI.
describe('parseMissingIdentity', () => {
  it('returns the field names after "missing: "', () => {
    expect(parseMissingIdentity('Seller identity incomplete, missing: sellerType, taxIdentificationNumber'))
      .toEqual(['sellerType', 'taxIdentificationNumber'])
  })

  it('returns [] for any other message', () => {
    expect(parseMissingIdentity('Invalid value')).toEqual([])
    expect(parseMissingIdentity('')).toEqual([])
  })
})

describe('identityErrors', () => {
  const base = { sellerType: '', dateOfBirth: '', taxIdentificationNumber: '', businessRegistrationNumber: '' } as const

  it('requires nothing unless required is passed (IDENTITY_REQUIRED is off)', () => {
    expect(IDENTITY_REQUIRED).toBe(false)
    expect(identityErrors({ ...base }, '2026-12-10')).toEqual({})
  })

  it('requires type, tax id and the type-specific field when required', () => {
    expect(Object.keys(identityErrors({ ...base }, '2026-12-10', true)).sort()).toEqual(['sellerType', 'taxIdentificationNumber'])
    expect(Object.keys(identityErrors({ ...base, sellerType: 'INDIVIDUAL', taxIdentificationNumber: '1' }, '2026-12-10', true))).toEqual(['dateOfBirth'])
    expect(Object.keys(identityErrors({ ...base, sellerType: 'ENTITY', taxIdentificationNumber: '1' }, '2026-12-10', true))).toEqual(['businessRegistrationNumber'])
    expect(identityErrors({ ...base, sellerType: 'ENTITY', taxIdentificationNumber: '1', businessRegistrationNumber: 'HRB 1' }, '2026-12-10', true)).toEqual({})
  })

  it('limits both ids to 64 characters', () => {
    const errs = identityErrors(
      { ...base, taxIdentificationNumber: 'x'.repeat(65), businessRegistrationNumber: 'y'.repeat(65), sellerType: 'ENTITY' },
      '2026-12-10',
    )
    expect(errs.taxIdentificationNumber).toBeTruthy()
    expect(errs.businessRegistrationNumber).toBeTruthy()
    expect(identityErrors({ ...base, taxIdentificationNumber: 'x'.repeat(64) }, '2026-12-10')).toEqual({})
  })

  it('accepts dateOfBirth only for INDIVIDUAL and not in the future', () => {
    expect(identityErrors({ ...base, sellerType: 'INDIVIDUAL', dateOfBirth: '1990-05-01' }, '2026-12-10')).toEqual({})
    expect(identityErrors({ ...base, sellerType: 'INDIVIDUAL', dateOfBirth: '2027-01-01' }, '2026-12-10').dateOfBirth).toBeTruthy()
    // the other type's value is ignored, never an error (its input is not shown)
    expect(identityErrors({ ...base, sellerType: 'ENTITY', dateOfBirth: '1990-05-01' }, '2026-12-10')).toEqual({})
  })

  it('accepts businessRegistrationNumber only for ENTITY', () => {
    expect(identityErrors({ ...base, sellerType: 'ENTITY', businessRegistrationNumber: 'HRB 1' }, '2026-12-10')).toEqual({})
    expect(identityErrors({ ...base, sellerType: 'INDIVIDUAL', businessRegistrationNumber: 'HRB 1' }, '2026-12-10')).toEqual({})
    expect(identityErrors({ ...base, sellerType: 'INDIVIDUAL', businessRegistrationNumber: 'y'.repeat(65) }, '2026-12-10')).toEqual({})
  })
})

describe('identityPatch', () => {
  const empty = { sellerType: '', dateOfBirth: '', taxIdentificationNumber: '', businessRegistrationNumber: '' } as const

  it('sends only changed fields on PATCH', () => {
    const orig = { ...empty, sellerType: 'INDIVIDUAL', taxIdentificationNumber: '123' } as const
    expect(identityPatch({ ...orig, dateOfBirth: '1990-05-01' }, orig)).toEqual({ dateOfBirth: '1990-05-01' })
    expect(identityPatch({ ...orig }, orig)).toEqual({})
  })

  it('sends only filled fields on onboarding', () => {
    expect(identityPatch({ ...empty })).toEqual({})
    expect(identityPatch({ ...empty, sellerType: 'ENTITY', businessRegistrationNumber: ' HRB 1 ' }, EMPTY_IDENTITY))
      .toEqual({ sellerType: 'ENTITY', businessRegistrationNumber: 'HRB 1' })
  })
})

describe('other types value is ignored', () => {
  const empty = { sellerType: '', dateOfBirth: '', taxIdentificationNumber: '', businessRegistrationNumber: '' } as const

  it('PATCH never sends dateOfBirth for ENTITY or businessRegistrationNumber for INDIVIDUAL', () => {
    expect(identityPatch({ ...empty, sellerType: 'ENTITY', dateOfBirth: '1990-05-01', businessRegistrationNumber: 'HRB 1' }, empty))
      .toEqual({ sellerType: 'ENTITY', businessRegistrationNumber: 'HRB 1' })
    expect(identityPatch({ ...empty, sellerType: 'INDIVIDUAL', dateOfBirth: '1990-05-01', businessRegistrationNumber: 'HRB 1' }, empty))
      .toEqual({ sellerType: 'INDIVIDUAL', dateOfBirth: '1990-05-01' })
  })

  it('onboarding never sends the other type field', () => {
    expect(identityPatch({ ...empty, sellerType: 'ENTITY', dateOfBirth: '1990-05-01' })).toEqual({ sellerType: 'ENTITY' })
    expect(identityPatch({ ...empty, sellerType: 'INDIVIDUAL', businessRegistrationNumber: 'HRB 1' })).toEqual({ sellerType: 'INDIVIDUAL' })
  })
})

describe('splitMissingIdentity', () => {
  it('separates form fields from names the form does not have', () => {
    expect(splitMissingIdentity('Seller identity incomplete, missing: sellerType, legalName, dateOfBirth'))
      .toEqual({ known: ['sellerType', 'dateOfBirth'], unknown: ['legalName'] })
  })
})

describe('parseFreeShippingThreshold', () => {
  it('treats blank as no threshold', () => {
    expect(parseFreeShippingThreshold('  ')).toEqual({ ok: true, value: null })
  })
  it('accepts a comma decimal', () => {
    expect(parseFreeShippingThreshold('49,90')).toEqual({ ok: true, value: 49.9 })
  })
  it('rejects zero, below 0.01, negatives and non-numbers', () => {
    for (const raw of ['0', '0,001', '-5', 'abc']) expect(parseFreeShippingThreshold(raw)).toEqual({ ok: false })
  })
  it('reads a thousands dot as thousands, not as a decimal point', () => {
    expect(parseFreeShippingThreshold('1.299')).toEqual({ ok: true, value: 1299 })
    expect(parseFreeShippingThreshold('1.299,00')).toEqual({ ok: true, value: 1299 })
  })
  it('accepts the 0.01 minimum', () => {
    expect(parseFreeShippingThreshold('0,01')).toEqual({ ok: true, value: 0.01 })
  })
})

describe('identityServerErrors', () => {
  it('maps known missing fields to field errors and counts the unknown ones', () => {
    expect(identityServerErrors('Seller identity incomplete, missing: sellerType, legalName'))
      .toEqual({ fieldErrors: { sellerType: 'Bitte angeben.' }, unknownCount: 1 })
  })

  it('is empty for any other message', () => {
    expect(identityServerErrors('Invalid value')).toEqual({ fieldErrors: {}, unknownCount: 0 })
  })
})

describe('vatIdError with the brand country (ISS-0042)', () => {
  it('requires an id for an EU brand when asked to, not for a non-EU brand', () => {
    expect(vatIdError('', 'FR', true)).not.toBeNull()
    expect(vatIdError('', 'CH', true)).toBeNull()
    expect(vatIdError('', 'FR', false)).toBeNull()
  })

  it('wants the EU id to start with the brand country, Greece with EL', () => {
    expect(vatIdError('DE123456789', 'FR')).not.toBeNull()
    expect(vatIdError('EL123456789', 'GR')).toBeNull()
    expect(vatIdError('GR123456789', 'GR')).not.toBeNull()
  })
})
