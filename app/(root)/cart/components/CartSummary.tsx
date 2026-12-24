'use client'

import Image from 'next/image'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { formatEuro } from '@/lib/format'
import { useShippingEstimate } from '@/hooks/useBrandShipping'
import { PAYMENT_METHODS } from '@/lib/paymentMethods'
import ShippingInfo from './ShippingInfo'

interface CartSummaryProps {
  subtotal: number;
  items: { productId: string; brand: string; price: number; quantity: number }[];
}

function Row({ label, value, bold, info }: { label: string; value: string; bold?: boolean; info?: React.ReactNode }) {
  return (
    <div
      className={cn(
        'flex justify-between items-baseline font-league-spartan',
        bold ? 'text-sm text-enunas-black' : 'text-xs text-enunas-gray-medium'
      )}
    >
      <span>{label}{info}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  )
}

export default function CartSummary({ subtotal, items }: CartSummaryProps) {
  // Estimate only — the backend prices shipping per brand and confirms it at checkout.
  const { lines: shippingLines, total: shipping } = useShippingEstimate(items)
  const total = subtotal + shipping

  return (
    <aside className="relative bg-enunas-off-white p-7 lg:p-8 lg:sticky lg:top-28 h-fit">
      {/* The two hairlines of the buttons, as on the checkout's order summary. */}
      <span aria-hidden className="absolute left-0 top-[6px] h-px w-full bg-enunas-purple/30" />
      <span aria-hidden className="absolute left-0 bottom-[6px] h-px w-full bg-enunas-purple/30" />
      <h2 className="font-cormorant text-[18px] tracking-[0.06em] text-enunas-black mb-6">
        Bestellübersicht
      </h2>

      <div className="flex flex-col gap-3 mb-5">
        <Row label="Zwischensumme" value={formatEuro(subtotal)} />
        <Row label="Versand" value={formatEuro(shipping)} info={<ShippingInfo lines={shippingLines} />} />
        <div className="h-px bg-enunas-gray-light my-1.5" />
        <Row label="Gesamt" value={formatEuro(total)} bold />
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

      <p className="font-cormorant text-[16px] tracking-[0.06em] text-enunas-gray-dark text-center mt-6 mb-3">
        Sichere Zahlung mit
      </p>
      <div className="flex flex-wrap justify-center gap-1.5">
        {PAYMENT_METHODS.map(({ file, label }) => (
          <Image key={file} src={`/assets/icons/payment/${file}.svg`} alt={label} width={60} height={40} className="w-10 h-auto" />
        ))}
      </div>
    </aside>
  )
}
