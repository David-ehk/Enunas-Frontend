import { describe, it, expect } from 'vitest'
import { groupIncompleteByBrand } from './safetyIncomplete'

describe('groupIncompleteByBrand', () => {
  it('groups rows per brand and keeps the reminder time', () => {
    const rows = [
      { productId: 1, productName: 'A', brandId: 3, brandName: 'Zed', missingFields: ['manufacturerName'], safetyReminderSentAt: null },
      { productId: 2, productName: 'B', brandId: 1, brandName: 'Alpha', missingFields: ['manufacturerEmail'], safetyReminderSentAt: '2026-12-01T10:00:00Z' },
      { productId: 3, productName: 'C', brandId: 3, brandName: 'Zed', missingFields: ['manufacturerAddress'], safetyReminderSentAt: null },
    ]
    const g = groupIncompleteByBrand(rows)
    expect(g.map(b => b.brandName)).toEqual(['Alpha', 'Zed'])
    expect(g[1].products.map(p => p.productId)).toEqual([1, 3])
    expect(g[0].reminderSentAt).toBe('2026-12-01T10:00:00Z')
    expect(g[1].reminderSentAt).toBeNull()
  })
})
