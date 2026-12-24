import type { ProductSales } from '@/lib/adminProductColumns'
import type { AdminApiProduct } from '@/types/api'
import { NOT_AVAILABLE } from './loadable'
import { fmtEur, TD } from './shared'

/** What was sold of a product. `sales` is null when the orders could not be loaded. */
export default function ProductSalesCell({ product, sales }: { product: AdminApiProduct; sales: ProductSales | null }) {
  const sold = sales?.get(String(product.id))
  if (!sold) return <TD><span className="text-[12px] text-[#767676]">{sales ? '—' : NOT_AVAILABLE}</span></TD>
  return (
    <TD>
      <div style={{ fontFamily: 'var(--font-league-spartan)' }}>
        <span className="text-[13px] font-medium text-[#0A0A0A]">{sold.count}×</span>
        <span className="text-[12px] text-[#6B6B6B] ml-1">{fmtEur(sold.revenue)}</span>
      </div>
    </TD>
  )
}
