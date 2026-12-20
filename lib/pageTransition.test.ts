import { describe, it, expect } from 'vitest'
import { isCurtainFreePath } from './pageTransition'

describe('curtain-free pages', () => {
  it('flags the checkout and everything below it', () => {
    expect(isCurtainFreePath('/checkout')).toBe(true)
    expect(isCurtainFreePath('/checkout/')).toBe(true)
    expect(isCurtainFreePath('/checkout/bestaetigung')).toBe(true)
  })

  it('flags product pages but not the catalogue or other pages', () => {
    expect(isCurtainFreePath('/bekleidung/nike/air-max')).toBe(true)
    expect(isCurtainFreePath('/bekleidung/nike')).toBe(false)
    expect(isCurtainFreePath('/bekleidung')).toBe(false)
    expect(isCurtainFreePath('/marken')).toBe(false)
    expect(isCurtainFreePath('/checkoutx')).toBe(false)
  })
})
