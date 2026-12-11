export const SAFETY_CONTACT_FIELDS = [
  'manufacturerName',
  'manufacturerAddress',
  'manufacturerEmail',
  'euResponsibleName',
  'euResponsibleAddress',
  'euResponsibleEmail',
] as const

export type SafetyForm = Record<(typeof SAFETY_CONTACT_FIELDS)[number], string> & {
  safetyInformation?: string
  producerGuaranteeYears?: string
}

export type SafetyFieldKey =
  | (typeof SAFETY_CONTACT_FIELDS)[number]
  | 'safetyInformation'
  | 'producerGuaranteeYears'

export const SAFETY_FIELD_LABELS: Record<SafetyFieldKey, string> = {
  manufacturerName: 'Name des Herstellers',
  manufacturerAddress: 'Anschrift des Herstellers',
  manufacturerEmail: 'E-Mail des Herstellers',
  euResponsibleName: 'Name des EU-Verantwortlichen',
  euResponsibleAddress: 'Anschrift des EU-Verantwortlichen',
  euResponsibleEmail: 'E-Mail des EU-Verantwortlichen',
  safetyInformation: 'Sicherheitshinweise',
  producerGuaranteeYears: 'Herstellergarantie (Jahre)',
}

export function isSafetyFieldKey(f: string): f is SafetyFieldKey {
  return Object.hasOwn(SAFETY_FIELD_LABELS, f)
}

export function safetyFieldLabel(f: string): string {
  return isSafetyFieldKey(f) ? SAFETY_FIELD_LABELS[f] : f
}

export const EMPTY_SAFETY_FORM: SafetyForm = {
  manufacturerName: '', manufacturerAddress: '', manufacturerEmail: '',
  euResponsibleName: '', euResponsibleAddress: '', euResponsibleEmail: '',
  safetyInformation: '', producerGuaranteeYears: '',
}

export function safetyFromBrand(src: Partial<Record<(typeof SAFETY_CONTACT_FIELDS)[number], string | null>> | null | undefined): SafetyForm {
  const out: SafetyForm = { ...EMPTY_SAFETY_FORM }
  for (const k of SAFETY_CONTACT_FIELDS) out[k] = src?.[k] ?? ''
  return out
}

const TEXT_KEYS = [...SAFETY_CONTACT_FIELDS, 'safetyInformation'] as const

export function safetyPatch(form: SafetyForm, initial: Partial<SafetyForm>): Record<string, string | number> {
  const out: Record<string, string | number> = {}
  for (const key of TEXT_KEYS) {
    const now = (form[key] ?? '').trim()
    const before = (initial[key] ?? '').trim()
    if (now !== before) out[key] = now
  }
  const years = (form.producerGuaranteeYears ?? '').trim()
  if (years !== '' && years !== (initial.producerGuaranteeYears ?? '').trim()) {
    out.producerGuaranteeYears = parseInt(years, 10)
  }
  return out
}

export const SAFETY_BANNER = 'Bitte die Produktsicherheit prüfen.'

export function validateSafetyForm(form: SafetyForm): Record<string, string> {
  const errors: Record<string, string> = {}
  for (const key of SAFETY_CONTACT_FIELDS) {
    const v = (form[key] ?? '').trim()
    if (v.length > 500) errors[key] = 'Maximal 500 Zeichen.'
    else if (key.endsWith('Email') && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) errors[key] = 'Bitte eine gültige E-Mail-Adresse eingeben.'
  }
  if ((form.safetyInformation ?? '').trim().length > 4000) errors.safetyInformation = 'Maximal 4000 Zeichen.'
  const y = (form.producerGuaranteeYears ?? '').trim()
  if (y && (!/^\d+$/.test(y) || +y < 1 || +y > 30)) errors.producerGuaranteeYears = 'Ganze Zahl von 1 bis 30.'
  return errors
}
