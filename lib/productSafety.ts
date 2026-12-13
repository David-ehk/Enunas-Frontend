import type { ProductSafety } from '@/types/api'

export interface SafetyRowContent {
  manufacturer: string[]
  euResponsible: string[] | null
  safetyInformation: string | null
  sku: string | null
}

const lines = (...parts: (string | null)[]): string[] =>
  parts.filter((p): p is string => !!p && p.trim() !== '')

export function safetyRowContent(s: ProductSafety | null, sku: string | null): SafetyRowContent | null {
  if (!s) return null
  const eu = lines(s.euResponsibleName, s.euResponsibleAddress, s.euResponsibleEmail)
  return {
    manufacturer: lines(s.manufacturerName, s.manufacturerAddress, s.manufacturerEmail),
    euResponsible: eu.length > 0 ? eu : null,
    safetyInformation: s.safetyInformation?.trim() ? s.safetyInformation : null,
    sku: sku || null,
  }
}

/** Anything worth opening: an article number alone is not (it is already in the product details). */
export function hasSafetyDetails(c: SafetyRowContent | null): boolean {
  return !!c && (c.manufacturer.length > 0 || c.euResponsible !== null || c.safetyInformation !== null)
}
