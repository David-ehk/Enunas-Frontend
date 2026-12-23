import type { AdminApiProduct } from '@/types/api'

export interface LowStockRow { id: string; name: string; soldOut: string[]; low: string[] }

/** One row per product with sold-out and low sizes, sold-out products first. */
export function groupLowStock(products: AdminApiProduct[], threshold: number): LowStockRow[] {
  const rows: LowStockRow[] = []
  for (const p of products) {
    const row: LowStockRow = { id: String(p.id), name: p.name, soldOut: [], low: [] }
    for (const v of p.variants ?? []) {
      const stock = v.stockQuantity ?? 0
      if (stock > threshold) continue
      const label = [v.color, v.size].filter(Boolean).join(' / ') || v.sku || '—'
      if (stock <= 0) row.soldOut.push(label)
      else row.low.push(`${label} (${stock})`)
    }
    if (row.soldOut.length || row.low.length) rows.push(row)
  }
  return rows.sort((a, b) => Number(b.soldOut.length > 0) - Number(a.soldOut.length > 0))
}
