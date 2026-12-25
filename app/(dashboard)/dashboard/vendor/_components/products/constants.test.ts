import { describe, it, expect } from 'vitest'
import { GENDERS, matchesStatusFilter } from './constants'

// Backend Gender enum is UNISEX | MEN | WOMEN (same as the PDP's `Gender` type). The wizard sent
// MALE/FEMALE, so choosing "Herren" or "Damen" made POST /products/create return 400 — found in
// the 30 Sep 2026 production E2E run.
describe('GENDERS', () => {
  it('only submits values the backend Gender enum accepts', () => {
    expect(GENDERS.map(g => g.id).sort()).toEqual(['MEN', 'UNISEX', 'WOMEN'])
  })

  it('maps Herren to MEN and Damen to WOMEN', () => {
    expect(GENDERS.find(g => g.label === 'Herren')?.id).toBe('MEN')
    expect(GENDERS.find(g => g.label === 'Damen')?.id).toBe('WOMEN')
  })
})

describe('matchesStatusFilter', () => {
  const statuses = ['ACTIVE', 'APPROVED', 'SUSPENDED', 'INACTIVE', 'ARCHIVED', 'REJECTED']
  const shown = (filter: string) => statuses.filter(s => matchesStatusFilter(filter, s))

  it('puts every product the shop shows under "Genehmigt", also ACTIVE, the status the backend sends', () => {
    expect(shown('APPROVED')).toEqual(['ACTIVE', 'APPROVED'])
  })
  it('puts blocked, inactive and archived products under "Deaktiviert"', () => {
    expect(shown('DEACTIVATED')).toEqual(['SUSPENDED', 'INACTIVE', 'ARCHIVED'])
  })
  it('keeps the other filters', () => {
    expect(shown('REJECTED')).toEqual(['REJECTED'])
    expect(shown('ALL')).toEqual(statuses)
  })
})
