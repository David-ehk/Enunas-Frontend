import { describe, it, expect } from 'vitest'
import { onlySize } from './onlySize'

describe('onlySize', () => {
  it('picks the size of a product made in one size, across colours, even when sold out', () => {
    expect(onlySize([{ size: 'S' }, { size: 'S' }])).toBe('S')
  })

  it('picks nothing when another size exists, sold out or not', () => {
    const variants = [{ size: 'S', stockQuantity: 5 }, { size: 'M', stockQuantity: 0 }]
    expect(onlySize(variants)).toBeNull()
  })

  it('picks nothing without variants', () => {
    expect(onlySize([])).toBeNull()
  })
})
