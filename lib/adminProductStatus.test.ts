import { describe, it, expect } from 'vitest'
import { productStatusTab } from './adminProductStatus'

describe('productStatusTab', () => {
  it.each([
    ['ACTIVE', 'APPROVED'],
    ['SUSPENDED', 'SUSPENDED'],
    ['HIDDEN', 'SUSPENDED'], // set by the page itself right after "Verstecken"
    ['REJECTED', 'REJECTED'],
    ['INACTIVE', 'DEACTIVATED'],
    ['ARCHIVED', 'DEACTIVATED'],
    ['PENDING', 'PENDING'],
  ])('%s belongs to the tab %s', (status, tab) => {
    expect(productStatusTab(status)).toBe(tab)
  })
})
