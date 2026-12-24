import { namesAfter } from '@/lib/api/serverMessages'
import { isEuCountry } from '@/lib/euCountries'
import { parseEuroInput } from '@/lib/euroInput'

/** The stored form of a VAT id: no whitespace, upper case. */
export function normalizeVatId(value: string): string {
  return value.replace(/\s+/g, '').toUpperCase()
}

/**
 * Error text for an invalid VAT id, or null. With the brand's `country`, an EU id must start with that
 * country (Greece: EL). `required` makes an empty value an error, for EU brands only.
 */
export function vatIdError(value: string, country?: string, required = false): string | null {
  const v = normalizeVatId(value)
  const eu = !!country && isEuCountry(country)
  if (!v) return required && eu ? 'USt-IdNr. ist für Brands in der EU Pflicht.' : null
  const prefix = country === 'GR' ? 'EL' : country
  if (eu && !v.startsWith(prefix as string)) return `Die USt-IdNr. muss zum Land passen und mit „${prefix}“ beginnen.`
  if (v.startsWith('DE')) {
    return /^DE\d{9}$/.test(v) ? null : 'Deutsche USt-IdNr.: „DE“ gefolgt von 9 Ziffern.'
  }
  return /^[A-Z]{2}[A-Z0-9]{2,12}$/.test(v) ? null : 'Ungültige USt-IdNr. — Ländercode + Nummer, z. B. DE123456789.'
}

/** Error text for an invalid postcode, or null. Germany is strict (5 digits); elsewhere lenient. */
export function postalCodeError(value: string, country: string): string | null {
  const v = value.trim()
  if (country === 'DE') return /^\d{5}$/.test(v) ? null : 'PLZ: 5 Ziffern.'
  return /^[A-Za-z0-9][A-Za-z0-9 -]{1,9}$/.test(v) ? null : 'Ungültige PLZ.'
}

/** Social handles are stored without the leading "@" the input's placeholder suggests. */
export function normalizeSocialHandle(value: string): string {
  return value.trim().replace(/^@+/, '')
}

// ---- Seller identity for the platform tax report (ISS-0023/0024) ----

/** Mirrors the backend flag app.tax.seller-identity-required; passed to identityErrors by the callers. */
export const IDENTITY_REQUIRED = false

export type SellerType = 'INDIVIDUAL' | 'ENTITY'

export interface IdentityForm {
  sellerType: SellerType | ''
  dateOfBirth: string
  taxIdentificationNumber: string
  businessRegistrationNumber: string
}

export type IdentityField = keyof IdentityForm

export const EMPTY_IDENTITY: IdentityForm = { sellerType: '', dateOfBirth: '', taxIdentificationNumber: '', businessRegistrationNumber: '' }

const MISSING_PREFIX = 'Seller identity incomplete, missing: '

/** Field names from a 400 "Seller identity incomplete, missing: a, b"; [] for any other message. */
export function parseMissingIdentity(serverMessage: string): string[] {
  if (!serverMessage.startsWith(MISSING_PREFIX)) return []
  return namesAfter(serverMessage, MISSING_PREFIX)
}

/** Field errors keyed by field. `today` is YYYY-MM-DD. Fields are mandatory only when `required`. */
export function identityErrors(f: IdentityForm, today: string, required = false): Partial<Record<IdentityField, string>> {
  const errs: Partial<Record<IdentityField, string>> = {}
  const tin = f.taxIdentificationNumber.trim()
  const brn = f.businessRegistrationNumber.trim()
  if (required) {
    if (!f.sellerType) errs.sellerType = 'Bitte auswählen.'
    if (!tin) errs.taxIdentificationNumber = 'Pflichtangabe.'
    if (f.sellerType === 'INDIVIDUAL' && !f.dateOfBirth) errs.dateOfBirth = 'Pflichtangabe.'
    if (f.sellerType === 'ENTITY' && !brn) errs.businessRegistrationNumber = 'Pflichtangabe.'
  }
  if (tin.length > 64) errs.taxIdentificationNumber = 'Maximal 64 Zeichen.'
  if (f.sellerType === 'ENTITY' && brn.length > 64) errs.businessRegistrationNumber = 'Maximal 64 Zeichen.'
  // The other type's value is not shown in the form, so it is ignored, never an error.
  if (f.sellerType === 'INDIVIDUAL' && f.dateOfBirth > today) errs.dateOfBirth = 'Das Datum darf nicht in der Zukunft liegen.'
  return errs
}

export type IdentityBody = Partial<Record<Exclude<IdentityField, 'sellerType'>, string>> & { sellerType?: SellerType }

/** Whether the field belongs to the selected seller type (the other type's input is hidden). */
function fieldApplies(k: IdentityField, form: IdentityForm): boolean {
  if (k === 'dateOfBirth') return form.sellerType === 'INDIVIDUAL'
  if (k === 'businessRegistrationNumber') return form.sellerType === 'ENTITY'
  return true
}

export const IDENTITY_FIELDS: IdentityField[] = ['sellerType', 'dateOfBirth', 'taxIdentificationNumber', 'businessRegistrationNumber']

/** Body with the filled fields that differ from `original` (default: nothing stored, i.e. every filled field). */
export function identityPatch(form: IdentityForm, original: IdentityForm = EMPTY_IDENTITY): IdentityBody {
  const out: IdentityBody = {}
  for (const k of IDENTITY_FIELDS) {
    if (!fieldApplies(k, form)) continue
    const v = form[k].trim()
    if (v && v !== original[k].trim()) Object.assign(out, { [k]: v })
  }
  return out
}

/** Splits a 400's missing names into fields the form has and names it does not (shown as a general error). */
export function splitMissingIdentity(serverMessage: string): { known: IdentityField[]; unknown: string[] } {
  const names = parseMissingIdentity(serverMessage)
  const isField = (n: string): n is IdentityField => IDENTITY_FIELDS.some(f => f === n)
  return { known: names.filter(isField), unknown: names.filter(n => !isField(n)) }
}

/** Field errors ("Bitte angeben.") for the fields a 400 reported missing, plus how many names the form lacks. */
export function identityServerErrors(serverMessage: string): { fieldErrors: Partial<Record<IdentityField, string>>; unknownCount: number } {
  const { known, unknown } = splitMissingIdentity(serverMessage)
  return { fieldErrors: Object.fromEntries(known.map(f => [f, 'Bitte angeben.'])), unknownCount: unknown.length }
}

// Blank = no free-shipping threshold (null). Anything below 0.01 is invalid: 0 would mean "always free".
export function parseFreeShippingThreshold(raw: string): { ok: true; value: number | null } | { ok: false } {
  if (raw.trim() === '') return { ok: true, value: null }
  const value = parseEuroInput(raw)
  if (value === null || value < 0.01) return { ok: false }
  return { ok: true, value }
}
