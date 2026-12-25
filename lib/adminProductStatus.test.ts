import { describe, it, expect } from 'vitest'
import { productStatusTab, vendorProductStatusTab } from './adminProductStatus'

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

describe('vendorProductStatusTab', () => {
  it.each(['SUSPENDED', 'HIDDEN'])('shows the brand a product the admin hid (%s) as "Deaktiviert"', status => {
    expect(vendorProductStatusTab(status)).toBe('DEACTIVATED')
  })
  it.each(['ACTIVE', 'PENDING', 'REJECTED', 'INACTIVE', 'ARCHIVED'])('puts %s under the same tab as for the admin', status => {
    expect(vendorProductStatusTab(status)).toBe(productStatusTab(status))
  })
})
