import type { BrandShippingLine } from '@/lib/pricing'
import { formatEuro } from '@/lib/format'

interface BrandShippingNotesProps {
  lines: BrandShippingLine[]
  className?: string
  lineClassName?: string
  hintClassName?: string
}

/** Per-brand shipping lines and free-shipping progress; the cart totals use the same lines. */
export default function BrandShippingNotes({ lines, className, lineClassName, hintClassName }: BrandShippingNotesProps) {
  if (lines.length === 0) return null
  return (
    <div className={className}>
      {lines.map(l => (
        <div key={l.brand}>
          <p className={lineClassName}>
            Versand {l.brand}: {l.free ? 'kostenlos' : formatEuro(l.cost)}
          </p>
          {l.remaining != null && l.remaining > 0 && (
            <p className={hintClassName}>
              Noch {formatEuro(l.remaining)} bis zum kostenlosen Versand bei {l.brand}
            </p>
          )}
        </div>
      ))}
      <p className={hintClassName}>Jede Marke versendet selbst, daher Versand pro Marke.</p>
    </div>
  )
}
