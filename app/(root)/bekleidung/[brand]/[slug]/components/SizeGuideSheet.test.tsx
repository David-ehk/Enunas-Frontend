// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import SizeGuideSheet from './SizeGuideSheet'
import { SIZE_CHART, type ProductGender } from '@/lib/fitFinder'

afterEach(cleanup)

const open = (productGender: ProductGender) =>
  render(<SizeGuideSheet open onOpenChange={() => {}} productGender={productGender} kind="top" offered={[]} onAddToCart={() => {}} />)

const tabs = () => screen.queryByRole('group', { name: 'Damen oder Herren' })
const chestM = (g: 'women' | 'men') => SIZE_CHART[g].M.chest.join('–')

describe('SizeGuideSheet', () => {
  it.each([
    ['UNISEX', 'men'],
    ['MEN', 'men'],
    ['WOMEN', 'women'],
  ] as const)('shows one chart for a %s product, without a Damen/Herren choice', (product, chart) => {
    open(product)
    expect(tabs()).toBeNull()
    expect(screen.getByRole('cell', { name: chestM(chart) })).toBeTruthy()
  })

  it('offers both charts when the product has no gender', () => {
    open(null)
    expect(tabs()).not.toBeNull()
  })
})
