import type { ApiOrder } from '@/types/api'
import { fmtEur } from './shared'

/** Why an offer order earns less: Enunas pays the discount out of its commission. */
export default function UpsellMarginBox({ order }: { order: ApiOrder }) {
  const { upsellDiscountAmount, upsellMargin } = order
  if (!upsellMargin) return null
  const rows: [string, number | null | undefined][] = [
    ['Rabatt für den Kunden (inkl. MwSt.)', upsellDiscountAmount],
    ['Provision ohne Angebot', upsellMargin.commissionBefore],
    ['Kosten für Enunas', upsellMargin.commissionBefore - upsellMargin.commissionAfter],
    ['Provision übrig', upsellMargin.commissionAfter],
  ]
  return (
    <section aria-label="Angebot nach dem Kauf" className="border-t border-[#EBEBEB] pt-4 mb-4">
      <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] font-medium mb-2">Angebot nach dem Kauf</p>
      <dl className="max-w-sm space-y-1 text-[13px]">
        {rows.map(([label, amount]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="text-[#6B6B6B]">{label}</dt>
            <dd className="tabular-nums text-[#0A0A0A]">{fmtEur(amount ?? 0)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-[12px] text-[#6B6B6B]">
        Provision netto, Stand beim Kauf: spätere Stornos und Erstattungen sind nicht abgezogen. Den Rabatt trägt Enunas, nicht die Marke.
      </p>
    </section>
  )
}
