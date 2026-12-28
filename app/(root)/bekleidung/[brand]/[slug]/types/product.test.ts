import { expect, it } from 'vitest'
import { sortedSizes, type Variant } from './product'

it('offers every size the brand sells, 3XL too, from small to large and each once', () => {
  const variants = ['3XL', 'M', 'XXL', 'M', 'XS'].map(size => ({ size })) as Variant[]
  expect(sortedSizes(variants)).toEqual(['XS', 'M', 'XXL', '3XL'])
})
