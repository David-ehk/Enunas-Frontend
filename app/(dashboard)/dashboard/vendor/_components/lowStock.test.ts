import { describe, it, expect } from 'vitest'
import { groupLowStock } from './lowStock'
import type { AdminApiProduct } from '@/types/api'

const product = (name: string, variants: { color: string; size: string; stockQuantity: number }[]) =>
  ({ id: name, name, variants: variants.map((v, i) => ({ id: String(i), ...v })) }) as unknown as AdminApiProduct

describe('groupLowStock', () => {
  it('lists each product once, with sold-out and low sizes apart', () => {
    const rows = groupLowStock([product('Hoodie', [
      { color: 'BLACK', size: 'S', stockQuantity: 0 },
      { color: 'BLACK', size: 'M', stockQuantity: 5 },
      { color: 'BLACK', size: 'L', stockQuantity: 6 },
    ])], 5)
    expect(rows).toEqual([{ id: 'Hoodie', name: 'Hoodie', soldOut: ['BLACK / S'], low: ['BLACK / M (5)'] }])
  })

  it('puts sold-out products before low ones and drops stocked ones', () => {
    const rows = groupLowStock([
      product('Low', [{ color: 'RED', size: 'S', stockQuantity: 2 }]),
      product('Full', [{ color: 'RED', size: 'S', stockQuantity: 40 }]),
      product('Out', [{ color: 'RED', size: 'S', stockQuantity: 0 }]),
    ], 5)
    expect(rows.map(r => r.name)).toEqual(['Out', 'Low'])
  })
})
