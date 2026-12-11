import type { SafetyIncompleteRow } from '@/types/api'

export interface IncompleteBrandGroup {
  brandId: number
  brandName: string
  reminderSentAt: string | null
  products: { productId: number; productName: string; missingFields: string[] }[]
}

export function groupIncompleteByBrand(rows: SafetyIncompleteRow[]): IncompleteBrandGroup[] {
  const map = new Map<number, IncompleteBrandGroup>()
  for (const r of rows) {
    let g = map.get(r.brandId)
    if (!g) {
      g = { brandId: r.brandId, brandName: r.brandName, reminderSentAt: r.safetyReminderSentAt, products: [] }
      map.set(r.brandId, g)
    }
    g.products.push({ productId: r.productId, productName: r.productName, missingFields: r.missingFields })
  }
  return [...map.values()].sort((a, b) => a.brandName.localeCompare(b.brandName, 'de'))
}
