import { FetchError } from './api/fetcher'
import type { AdminBrand } from '@/types/api'

export type VatCheckOutcome = 'checked' | 'skipped' | 'unavailable' | 'error'

// Handoff §5.2: a 200 with an unchanged vatIdVerifiedAt means the backend silently skipped the check.
export function vatCheckOutcome(before: string | null | undefined, after: AdminBrand | Error): VatCheckOutcome {
  if (after instanceof Error) return after instanceof FetchError && after.status === 502 ? 'unavailable' : 'error'
  return (after.vatIdVerifiedAt ?? null) === (before ?? null) ? 'skipped' : 'checked'
}

export function vatNoticeText(outcome: VatCheckOutcome): string | null {
  if (outcome === 'skipped') return 'Keine Prüfung möglich: USt-IdNr. fehlt oder nicht konfiguriert'
  if (outcome === 'unavailable') return 'Der Prüfdienst ist gerade nicht erreichbar.'
  if (outcome === 'error') return 'Prüfung fehlgeschlagen — bitte erneut versuchen.'
  return null
}
