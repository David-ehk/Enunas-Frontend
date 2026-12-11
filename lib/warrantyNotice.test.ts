import { describe, it, expect } from 'vitest'
import { warrantySlotMode } from './warrantyNotice'

describe('warrantySlotMode', () => {
  it('renders nothing in production while the asset is missing', () => {
    expect(warrantySlotMode('production')).toBe('hidden')
  })
  it('shows a placeholder in development while the asset is missing', () => {
    expect(warrantySlotMode('development')).toBe('devPlaceholder')
  })
})
