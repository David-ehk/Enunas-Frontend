import { describe, it, expect } from 'vitest'
import { readBrowseFilters, writeBrowseFilters, type BrowseFilters } from './browseFilterParams'

const none: BrowseFilters = {
  cat: 'alle', gender: [],
  filters: { kategorien: [], farben: [], groessen: [], marken: [], sortieren: '', catalogue: '' },
}

describe('filters in the address of /bekleidung', () => {
  it('come back unchanged, also with several values and special characters', () => {
    const chosen: BrowseFilters = {
      cat: 'hoodies', gender: ['damen', 'herren'],
      filters: { kategorien: [], farben: ['Schwarz', 'Weiß'], groessen: ['S', 'M'], marken: ['A & B, Co'], sortieren: 'preis-auf', catalogue: 'streetwear' },
    }
    const query = writeBrowseFilters('', chosen)
    expect(readBrowseFilters(new URLSearchParams(query))).toEqual(chosen)
  })

  it('keep a search, and leave nothing behind once they are reset', () => {
    const query = writeBrowseFilters('q=jacke&groessen=M&cat=hoodies', none)
    expect(query).toBe('q=jacke')
  })

  it('ignore a gender that does not exist', () => {
    expect(readBrowseFilters(new URLSearchParams('gender=xyz'))).toEqual(none)
  })
})
