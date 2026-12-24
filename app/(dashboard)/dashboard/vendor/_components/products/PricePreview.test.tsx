import { afterEach, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import PricePreview from './PricePreview'
import { readListingPrices } from '@/lib/euroInput'

afterEach(cleanup)

it('keeps net, VAT and customer price while only the sale price cannot be read', () => {
  render(<PricePreview prices={readListingPrices('119', '1,')} mode="GROSS" />)
  expect(screen.getByText('€ 100,00')).toBeTruthy()
  expect(screen.getByText('€ 19,00')).toBeTruthy()
  expect(screen.getByText('€ 119,00')).toBeTruthy()
  expect(screen.queryByText('So sehen Kunden den Preis:')).toBeNull()
})

it('shows nothing without a readable price', () => {
  const { container } = render(<PricePreview prices={readListingPrices('1,299', '')} mode="GROSS" />)
  expect(container.innerHTML).toBe('')
})
