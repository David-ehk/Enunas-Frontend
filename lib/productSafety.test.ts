import { describe, it, expect } from 'vitest'
import { safetyRowContent, hasSafetyDetails } from './productSafety'
import type { ProductSafety } from '@/types/api'

const full: ProductSafety = {
  manufacturerName: 'Muster GmbH',
  manufacturerAddress: 'Hauptstraße 1, 10115 Berlin',
  manufacturerEmail: 'info@muster.de',
  euResponsibleName: 'EU Rep SL',
  euResponsibleAddress: 'Calle 2, Madrid',
  euResponsibleEmail: 'rep@eu.es',
  safetyInformation: 'Nicht über 30 Grad waschen.',
  complete: true,
}

describe('safetyRowContent', () => {
  it('returns null (row hidden) when there is no safety data', () => {
    expect(safetyRowContent(null, 'SKU-1')).toBeNull()
  })

  it('lists name, address and email of manufacturer and EU responsible, plus info and sku', () => {
    expect(safetyRowContent(full, 'SKU-1')).toEqual({
      manufacturer: ['Muster GmbH', 'Hauptstraße 1, 10115 Berlin', 'info@muster.de'],
      euResponsible: ['EU Rep SL', 'Calle 2, Madrid', 'rep@eu.es'],
      safetyInformation: 'Nicht über 30 Grad waschen.',
      sku: 'SKU-1',
    })
  })

  it('skips null manufacturer fields', () => {
    const c = safetyRowContent({ ...full, manufacturerAddress: null }, null)
    expect(c?.manufacturer).toEqual(['Muster GmbH', 'info@muster.de'])
    expect(c?.sku).toBeNull()
  })

  it('has euResponsible null when all three EU fields are null', () => {
    const c = safetyRowContent({ ...full, euResponsibleName: null, euResponsibleAddress: null, euResponsibleEmail: null }, 'S')
    expect(c?.euResponsible).toBeNull()
  })

  it('does not change anything when complete is false', () => {
    expect(safetyRowContent({ ...full, complete: false }, 'SKU-1')).toEqual(safetyRowContent(full, 'SKU-1'))
  })
})

describe('hasSafetyDetails', () => {
  const none: ProductSafety = {
    manufacturerName: null, manufacturerAddress: null, manufacturerEmail: null,
    euResponsibleName: null, euResponsibleAddress: null, euResponsibleEmail: null,
    safetyInformation: null, complete: false,
  }

  it('is false without any data, even when there is an article number', () => {
    expect(hasSafetyDetails(safetyRowContent(null, 'SKU-1'))).toBe(false)
    expect(hasSafetyDetails(safetyRowContent(none, 'SKU-1'))).toBe(false)
  })

  it('is true with a manufacturer, an EU contact or a warning alone', () => {
    expect(hasSafetyDetails(safetyRowContent({ ...none, manufacturerName: 'Muster GmbH' }, null))).toBe(true)
    expect(hasSafetyDetails(safetyRowContent({ ...none, euResponsibleEmail: 'rep@eu.es' }, null))).toBe(true)
    expect(hasSafetyDetails(safetyRowContent({ ...none, safetyInformation: 'Vorsicht' }, null))).toBe(true)
  })
})
