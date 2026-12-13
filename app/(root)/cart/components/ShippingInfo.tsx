import InfoHint from '@/components/InfoHint'
import type { BrandShippingLine } from '@/lib/pricing'
import { formatEuro } from '@/lib/format'

/** Why shipping costs what it does: the per-brand split, free-shipping progress and the reason. */
export default function ShippingInfo({ lines }: { lines: BrandShippingLine[] }) {
  return (
    <InfoHint label="Info zum Versand" align="start">
      {lines.length > 1 && lines.map(l => (
        <span key={l.brand} className="block">{l.brand}: {l.free ? 'kostenlos' : formatEuro(l.cost)}</span>
      ))}
      {lines.map(l => l.remaining != null && l.remaining > 0 && (
        <span key={l.brand} className="block">Noch {formatEuro(l.remaining)} bis zum kostenlosen Versand bei {l.brand}</span>
      ))}
      <span className="block">Jede Marke versendet selbst, daher Versand pro Marke.</span>
    </InfoHint>
  )
}
