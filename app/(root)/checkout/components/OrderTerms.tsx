import Link from 'next/link'
import { LEGAL_LINKS } from '@/lib/legal/seller'

const LINKS = [
  { href: LEGAL_LINKS.withdrawalInstruction, label: '14 Tage Widerrufsrecht' },
  { href: LEGAL_LINKS.terms, label: 'AGB' },
  { href: LEGAL_LINKS.privacy, label: 'Datenschutz' },
]

/** The quiet line below every way to order (§ 312j BGB): where we deliver, and the customer's rights. */
export default function OrderTerms() {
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
