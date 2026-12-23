import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import BlurFilterBar from './BlurFilterBar'
import { BROWSE_SORTS } from '@/lib/productSorts'

vi.mock('next/navigation', () => ({ usePathname: () => '/bekleidung' }))

function setup(width: number, filterRowBottom: number) {
  Object.defineProperty(window, 'innerWidth', { value: width, configurable: true })
  const row = document.createElement('div')
  row.getBoundingClientRect = () => ({ bottom: filterRowBottom }) as DOMRect
  const on = { gender: vi.fn(), filter: vi.fn(), sort: vi.fn() }
  render(
    <BlurFilterBar
      watchRef={{ current: row }}
      selectedGenders={[]}
      onGenderToggle={on.gender}
      activeFilterCount={0}
      onOpenFilter={on.filter}
      onOpenAt={() => {}}
      sorts={BROWSE_SORTS}
      sortValue={BROWSE_SORTS[0].id}
      onSort={on.sort}
      catalogueValue=""
      onCatalogue={() => {}}
    />,
  )
  act(() => { window.dispatchEvent(new Event('scroll')) })
  return on
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
})

describe.each([['phone', 390], ['desktop', 1440]])('BlurFilterBar on %s', (_name, width) => {
  it('passes on gender, filter and sort choices once the filter row has scrolled away', () => {
    const on = setup(width, -10)

    fireEvent.click(screen.getByRole('button', { name: 'Damen' }))
    expect(on.gender).toHaveBeenCalledWith('damen')

    fireEvent.click(screen.getByRole('button', { name: 'Filter' }))
    expect(on.filter).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Sortieren' }))
    fireEvent.click(screen.getByRole('button', { name: BROWSE_SORTS[1].label }))
    expect(on.sort).toHaveBeenCalledWith(BROWSE_SORTS[1].id)
  })

  it('cannot be reached by keyboard while it is hidden', () => {
    setup(width, 100)
    const damen = screen.getByText('Damen')
    expect(getComputedStyle(damen).visibility).toBe('hidden')
  })
})
