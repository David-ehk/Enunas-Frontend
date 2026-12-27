import type { ReactNode } from 'react'
import Link from 'next/link'
import { LEGAL_LINKS } from '@/lib/legal/seller'

const LINKS = [
  { href: LEGAL_LINKS.withdrawalInstruction, label: '14 Tage Widerrufsrecht' },
  { href: LEGAL_LINKS.terms, label: 'AGB' },
  { href: LEGAL_LINKS.privacy, label: 'Datenschutz' },
]

interface Props {
  /** The expected delivery day. */
  delivery: ReactNode
}

/** The quiet lines below "Jetzt kaufen": what comes next, the customer's rights and the expected delivery day. */
export default function OrderTerms({ delivery }: Props) {
  return (
    <>
      <p className="text-center font-league-spartan text-[11px] leading-relaxed text-enunas-gray-medium">
        Zahlungsart wählst du im nächsten Schritt bei Mollie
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
      <p className="text-center font-league-spartan text-[13px] text-enunas-purple">{delivery}</p>
    </>
  )
}
