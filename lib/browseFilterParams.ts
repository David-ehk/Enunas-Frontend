export interface FilterState {
  kategorien: string[]
  farben:     string[]
  groessen:   string[]
  marken:     string[]
  sortieren:  string
  catalogue:  string
}

type Gender = 'damen' | 'herren'

export interface BrowseFilters {
  /** 'alle' is every category. */
  cat: string
  gender: Gender[]
  filters: FilterState
}

const LISTS = ['kategorien', 'farben', 'groessen', 'marken'] as const
const SINGLES = ['sortieren', 'catalogue'] as const

/** The choices /bekleidung keeps in its address, so that going back to it brings them back. */
export function readBrowseFilters(params: Pick<URLSearchParams, 'get' | 'getAll'>): BrowseFilters {
  return {
    cat: params.get('cat') ?? 'alle',
    gender: params.getAll('gender').filter((g): g is Gender => g === 'damen' || g === 'herren'),
    filters: {
      kategorien: params.getAll('kategorien'),
      farben: params.getAll('farben'),
      groessen: params.getAll('groessen'),
      marken: params.getAll('marken'),
      sortieren: params.get('sortieren') ?? '',
      catalogue: params.get('catalogue') ?? '',
    },
  }
}

/** `query` with these choices in it. Everything else in it, such as a search, stays. */
export function writeBrowseFilters(query: string, { cat, gender, filters }: BrowseFilters): string {
  const params = new URLSearchParams(query)
  for (const key of ['cat', 'gender', ...LISTS, ...SINGLES]) params.delete(key)
  if (cat !== 'alle') params.set('cat', cat)
  gender.forEach(g => params.append('gender', g))
  LISTS.forEach(key => filters[key].forEach(value => params.append(key, value)))
  SINGLES.forEach(key => { if (filters[key]) params.set(key, filters[key]) })
  return params.toString()
}
