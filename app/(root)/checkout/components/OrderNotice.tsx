import Link from 'next/link'
import type { OrderPrice } from '@/hooks/use-order-price'
import { formatEuro } from '@/lib/format'
import { LEGAL_LINKS } from '@/lib/legal/seller'

const LINKS = [
  { href: LEGAL_LINKS.withdrawalInstruction, label: '14 Tage Widerrufsrecht' },
  { href: LEGAL_LINKS.terms, label: 'AGB' },
  { href: LEGAL_LINKS.privacy, label: 'Datenschutz' },
]

/** The quiet line at every way to order (§ 312j BGB): where we deliver, and the customer's rights. */
export function OrderTerms() {
  return (
    <p className="text-center font-league-spartan text-[11px] leading-relaxed text-enunas-gray-medium">
      Lieferung innerhalb Deutschlands
      {LINKS.map(({ href, label }) => (
        <span key={href}>
          {' · '}
          <Link
            href={href}
            target="_blank"
            className="whitespace-nowrap underline underline-offset-2 hover:no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-enunas-purple"
          >
            {label}
          </Link>
        </span>
      ))}
    </p>
  )
}

interface Props {
  price: OrderPrice
  /** Null while it is not known. */
  total: number | null
}

/** Total and rights, directly above "Jetzt kaufen". */
export default function OrderNotice({ price, total }: Props) {
  return (
    <div className="space-y-2">
      <p className="flex items-baseline justify-between gap-4 font-league-spartan text-sm text-enunas-black">
        <span>Gesamt inkl. MwSt. und Versand</span>
        <span className="flex-shrink-0 tabular-nums">{total === null ? '…' : formatEuro(total)}</span>
      </p>
      {price.kind === 'final' && price.refusedCode && (
        <p role="status" className="font-league-spartan text-xs text-enunas-error">
          Der Gutscheincode „{price.refusedCode}“ wurde nicht angenommen. Der Gesamtpreis ist ohne Rabatt.
        </p>
      )}
      <OrderTerms />
    </div>
  )
}
