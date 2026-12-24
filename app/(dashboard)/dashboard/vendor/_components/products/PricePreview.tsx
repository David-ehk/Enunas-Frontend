import type { PriceInputMode } from '@/types/api'
import type { ListingPriceInput } from '@/lib/euroInput'
import { fmtEur } from '../../../admin/_components/shared'
import { round2, toGross } from './constants'

const FONT = { fontFamily: 'var(--font-league-spartan)' }

/** What the typed prices mean, before saving: net, VAT, gross and the price as the shop shows it. */
export default function PricePreview({ prices, mode }: { prices: ListingPriceInput; mode: PriceInputMode }) {
  if (prices.price === null) return null
  const gross = toGross(prices.price, mode)
  const net = mode === 'NET' ? prices.price : round2(prices.price / 1.19)
  const tiles = [
    { label: 'Netto',          value: net,                 color: '#2D2D2D' },
    // Difference of the two shown values (not net × 0.19), so the three always add up
    { label: 'MwSt. 19 %',     value: round2(gross - net), color: '#2D2D2D' },
    { label: 'Endkundenpreis', value: gross,               color: '#370E4D' },
  ]
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-px overflow-hidden border border-[#F0F0EB] bg-[#F0F0EB]">
        {tiles.map(({ label, value, color }) => (
          <div key={label} className="bg-[#FAFAF8] px-4 py-3">
            <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] mb-1" style={FONT}>{label}</p>
            <p className="text-[14px] font-semibold tabular-nums" style={{ ...FONT, color }}>{fmtEur(value)}</p>
          </div>
        ))}
      </div>
      {prices.ok && <p className="text-[13px] text-[#2D2D2D] tabular-nums" style={FONT}>
        <span>So sehen Kunden den Preis:</span>{' '}
        {prices.discountPrice === null
          ? <strong>{fmtEur(gross)}</strong>
          : <><strong>{fmtEur(toGross(prices.discountPrice, mode))}</strong> statt {fmtEur(gross)}</>}
      </p>}
    </div>
  )
}
