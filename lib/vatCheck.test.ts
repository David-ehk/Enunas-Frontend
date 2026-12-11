import { describe, it, expect } from 'vitest'
import { vatCheckOutcome, vatNoticeText } from './vatCheck'
import { FetchError } from './api/fetcher'
import type { AdminBrand } from '@/types/api'

const brand = (vatIdVerifiedAt: string | null): AdminBrand =>
  ({ id: '1', brandName: 'B', status: 'APPROVED', vatIdVerifiedAt }) as AdminBrand

describe('vatCheckOutcome', () => {
  it('is checked when vatIdVerifiedAt changed', () => {
    expect(vatCheckOutcome('2026-12-01T10:00:00Z', brand('2026-12-10T10:00:00Z'))).toBe('checked')
  })
  it('is checked when it was never verified before and now is', () => {
    expect(vatCheckOutcome(null, brand('2026-12-10T10:00:00Z'))).toBe('checked')
    expect(vatCheckOutcome(undefined, brand('2026-12-10T10:00:00Z'))).toBe('checked')
  })
  it('is skipped when vatIdVerifiedAt is unchanged', () => {
    expect(vatCheckOutcome('2026-12-01T10:00:00Z', brand('2026-12-01T10:00:00Z'))).toBe('skipped')
    expect(vatCheckOutcome(null, brand(null))).toBe('skipped')
    expect(vatCheckOutcome(undefined, brand(null))).toBe('skipped')
  })
  it('is unavailable on a 502', () => {
    expect(vatCheckOutcome(null, new FetchError(502, 'x'))).toBe('unavailable')
  })
  it('is error for any other failure', () => {
    expect(vatCheckOutcome(null, new FetchError(404, 'x'))).toBe('error')
    expect(vatCheckOutcome(null, new Error('network'))).toBe('error')
  })
})

describe('vatNoticeText', () => {
  it('has no notice for a successful check', () => {
    expect(vatNoticeText('checked')).toBeNull()
  })
  it('explains the other outcomes', () => {
    expect(vatNoticeText('skipped')).toBe('Keine Prüfung möglich: USt-IdNr. fehlt oder nicht konfiguriert')
    expect(vatNoticeText('unavailable')).toBe('Der Prüfdienst ist gerade nicht erreichbar.')
    expect(vatNoticeText('error')).toBe('Prüfung fehlgeschlagen — bitte erneut versuchen.')
  })
})
