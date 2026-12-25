import { EURO_INPUT_ERROR } from './euroInput'
import { describe, it, expect } from 'vitest'
import { vatIdError, postalCodeError, normalizeSocialHandle, normalizeVatId, parseMissingIdentity, splitMissingIdentity, identityErrors, identityPatch, identityServerErrors, EMPTY_IDENTITY, IDENTITY_REQUIRED, parseFreeShippingThreshold, returnAddressError } from './brandSettingsValidation'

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
    expect(identityErrors({ ...base }, '2026-12-10', 'AT')).toEqual({})
  })

  it('requires type, tax id and the type-specific field when required', () => {
    expect(Object.keys(identityErrors({ ...base }, '2026-12-10', 'AT', true)).sort()).toEqual(['sellerType', 'taxIdentificationNumber'])
    expect(Object.keys(identityErrors({ ...base, sellerType: 'INDIVIDUAL', taxIdentificationNumber: '12345678' }, '2026-12-10', 'AT', true))).toEqual(['dateOfBirth'])
    expect(Object.keys(identityErrors({ ...base, sellerType: 'ENTITY', taxIdentificationNumber: '12345678' }, '2026-12-10', 'AT', true))).toEqual(['businessRegistrationNumber'])
    expect(identityErrors({ ...base, sellerType: 'ENTITY', taxIdentificationNumber: '12345678', businessRegistrationNumber: 'FN 123456a' }, '2026-12-10', 'AT', true)).toEqual({})
  })

  it('limits both ids to 64 characters', () => {
    const errs = identityErrors(
      { ...base, taxIdentificationNumber: '1'.repeat(65), businessRegistrationNumber: '2'.repeat(65), sellerType: 'ENTITY' },
      '2026-12-10', 'AT',
    )
    expect(errs.taxIdentificationNumber).toBeTruthy()
    expect(errs.businessRegistrationNumber).toBeTruthy()
    expect(identityErrors({ ...base, taxIdentificationNumber: '1'.repeat(64) }, '2026-12-10', 'AT')).toEqual({})
  })

  it('accepts dateOfBirth only for INDIVIDUAL and not in the future', () => {
    expect(identityErrors({ ...base, sellerType: 'INDIVIDUAL', dateOfBirth: '1990-05-01' }, '2026-12-10', 'AT')).toEqual({})
    expect(identityErrors({ ...base, sellerType: 'INDIVIDUAL', dateOfBirth: '2027-01-01' }, '2026-12-10', 'AT').dateOfBirth).toBeTruthy()
    // the other type's value is ignored, never an error (its input is not shown)
    expect(identityErrors({ ...base, sellerType: 'ENTITY', dateOfBirth: '1990-05-01' }, '2026-12-10', 'AT')).toEqual({})
  })

  it('accepts businessRegistrationNumber only for ENTITY', () => {
    expect(identityErrors({ ...base, sellerType: 'ENTITY', businessRegistrationNumber: 'FN 123456a' }, '2026-12-10', 'AT')).toEqual({})
    expect(identityErrors({ ...base, sellerType: 'INDIVIDUAL', businessRegistrationNumber: 'HRB 1' }, '2026-12-10', 'AT')).toEqual({})
    expect(identityErrors({ ...base, sellerType: 'INDIVIDUAL', businessRegistrationNumber: 'y'.repeat(65) }, '2026-12-10', 'AT')).toEqual({})
  })
})

describe('identityPatch', () => {
  const empty = { sellerType: '', dateOfBirth: '', taxIdentificationNumber: '', businessRegistrationNumber: '' } as const

  it('sends only changed fields on PATCH', () => {
    const orig = { ...empty, sellerType: 'INDIVIDUAL', taxIdentificationNumber: '123' } as const
    expect(identityPatch({ ...orig, dateOfBirth: '1990-05-01' }, orig)).toEqual({ dateOfBirth: '1990-05-01' })
    expect(identityPatch({ ...orig }, orig)).toEqual({})
  })

  it('sends an emptied number as empty, because the server keeps a field that is left out', () => {
    const orig = { ...empty, sellerType: 'ENTITY', taxIdentificationNumber: '123', businessRegistrationNumber: 'HRB 1' } as const
    expect(identityPatch({ ...orig, taxIdentificationNumber: '', businessRegistrationNumber: ' ' }, orig))
      .toEqual({ taxIdentificationNumber: '', businessRegistrationNumber: '' })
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
    expect(parseFreeShippingThreshold('0')).toEqual({ ok: false, error: 'mindestens 0,01 € oder leer lassen.' })
    for (const raw of ['0,001', '-5', 'abc', '1,299']) expect(parseFreeShippingThreshold(raw)).toEqual({ ok: false, error: EURO_INPUT_ERROR })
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

// Brand portal, live test 24 Dec 2026: register number "12", tax id "34" and a return address
// without a postcode were saved.
describe('identityErrors with the brand country', () => {
  const errs = (businessRegistrationNumber: string, taxIdentificationNumber: string, country: string) =>
    Object.keys(identityErrors({ sellerType: 'ENTITY', dateOfBirth: '', businessRegistrationNumber, taxIdentificationNumber }, '2026-12-24', country))

  it('refuses numbers that cannot be German ones', () => {
    expect(errs('12', '34', 'DE')).toEqual(['taxIdentificationNumber', 'businessRegistrationNumber'])
    expect(errs('HRB', '1234567890123456', 'DE')).toEqual(['taxIdentificationNumber', 'businessRegistrationNumber'])
  })

  it.each(['HRB 12345', 'hra 1', 'HRB12345 B', 'Amtsgericht Berlin, HRB 12345', 'GnR 77', 'VR 4711', 'HRB Nr. 12345', 'HRB-Nr. 12345', 'HRB-12345', 'HRB: 12345'])('accepts the register number %s', brn => {
    expect(errs(brn, '', 'DE')).toEqual([])
  })

  it.each(['12345678901', '12 345 678 901', 'DE123456789', 'DE123456789-00001', '12/345/67890', '5133081508159'])('accepts the tax id %s', tin => {
    expect(errs('', tin, 'DE')).toEqual([])
  })

  it('only refuses obvious nonsense for other countries', () => {
    expect(errs('FN 123456a', '12-345/6789', 'AT')).toEqual([])
    expect(errs('12', '34', 'AT')).toEqual(['taxIdentificationNumber', 'businessRegistrationNumber'])
  })

  it('leaves empty optional fields alone', () => {
    expect(errs('', '', 'DE')).toEqual([])
  })
})

describe('returnAddressError', () => {
  const full = { street: 'Weg 1', postalCode: '10115', city: 'Berlin', country: 'DE' }

  it('accepts a complete address, and none at all (the business address is used then)', () => {
    expect(returnAddressError(full)).toBeNull()
    expect(returnAddressError({ street: ' ', postalCode: '', city: '', country: 'DE' })).toBeNull()
  })

  it('names what is missing in a partly filled address', () => {
    expect(returnAddressError({ ...full, postalCode: ' ' })).toBe('Es fehlt: PLZ. Fülle die Retourenadresse ganz aus oder lass Straße, PLZ und Ort leer.')
    expect(returnAddressError({ ...full, street: '', city: '' })).toBe('Es fehlt: Straße, Ort. Fülle die Retourenadresse ganz aus oder lass Straße, PLZ und Ort leer.')
  })

  it('checks the postcode format', () => {
    expect(returnAddressError({ ...full, postalCode: 'abc' })).toBe('PLZ: 5 Ziffern.')
  })
})
