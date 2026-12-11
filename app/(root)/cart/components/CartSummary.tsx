'use client'

import Link from 'next/link'
import { cn } from '@/lib/utils'
import { formatEuro } from '@/lib/format'
import { useShippingEstimate } from '@/hooks/useBrandShipping'
import { PAYMENT_BADGES } from '../constants'
import WarrantyNotice from '@/components/legal/WarrantyNotice'
import BrandShippingNotes from './BrandShippingNotes'

interface CartSummaryProps {
  subtotal: number;
  items: { brand: string; price: number; quantity: number }[];
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div
      className={cn(
        'flex justify-between font-league-spartan',
        bold ? 'text-base text-enunas-black font-medium' : 'text-sm text-enunas-gray-dark font-normal'
      )}
    >
      <span>{label}</span>
      <span>{value}</span>
    </div>
  )
}

export default function CartSummary({ subtotal, items }: CartSummaryProps) {
  // Estimate only — the backend prices shipping per brand and confirms it at checkout.
  const { lines: shippingLines, total: shipping } = useShippingEstimate(items)
  const total = subtotal + shipping

  return (
    <aside className="bg-enunas-off-white p-7 lg:p-8 lg:sticky lg:top-28 h-fit">
      <h2 className="font-league-spartan text-[11px] tracking-[0.25em] uppercase text-enunas-gray-medium mb-6">
        Bestellübersicht
      </h2>

      <div className="flex flex-col gap-3 mb-5">
        <Row label="Zwischensumme" value={formatEuro(subtotal)} />
        <Row label="Versand (geschätzt)" value={formatEuro(shipping)} />
        <div className="h-px bg-enunas-gray-light my-1.5" />
        <Row label="Gesamt" value={formatEuro(total)} bold />
      </div>

      <BrandShippingNotes
        lines={shippingLines}
        className="flex flex-col gap-1.5 mb-5"
        lineClassName="font-league-spartan text-xs text-enunas-gray-dark"
        hintClassName="font-league-spartan text-xs text-enunas-gray-medium"
      />

      <div className="mb-5 empty:hidden">
        <WarrantyNotice variant="cart" />
      </div>

      <Link
        href="/checkout"
        className="group relative block w-full overflow-hidden bg-enunas-purple text-white text-center py-5 hover:bg-enunas-purple-dark transition-colors duration-300 ease-out-expo mb-4"
      >
        <span className="absolute left-1/2 -translate-x-1/2 top-[14%] w-full h-[1px] bg-white/60 transition-all duration-500 ease-out group-hover:w-[70%]" />
        {/* font-light: white serif text on this solid purple fill reads visually heavier than
            the same weight does in dark-on-white contexts (irradiation) — Light (300, already
            loaded) is what actually renders as the site's normal elegant weight here. */}
        <span className="relative z-10 font-cormorant font-light text-[18px] tracking-[0.06em]">Zur Kasse</span>
        <span className="absolute left-1/2 -translate-x-1/2 bottom-[14%] w-full h-[1px] bg-white/60 transition-all duration-500 ease-out group-hover:w-[70%]" />
      </Link>
      <p className="font-league-spartan text-xs text-enunas-gray-medium text-center mb-2">
        Für die Bestellung ist ein Konto nötig
      </p>

      <p className="font-league-spartan text-[10px] tracking-[0.15em] uppercase text-enunas-gray-medium text-center mt-6 mb-3">
        Sichere Zahlung mit
      </p>
      <div className="flex justify-center gap-2">
        {PAYMENT_BADGES.map((p) => (
          <div
            key={p.code}
            className="px-2.5 py-1.5 bg-white border border-enunas-gray-light font-league-spartan text-[9px] tracking-[0.1em] text-enunas-gray-medium"
            title={p.label}
          >
            {p.code}
          </div>
        ))}
      </div>
    </aside>
  )
}
