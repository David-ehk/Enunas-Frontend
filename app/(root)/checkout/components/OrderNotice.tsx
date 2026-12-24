import Link from 'next/link'
import type { OrderPrice } from '@/hooks/use-order-price'
import { formatEuro } from '@/lib/format'
import { LEGAL_LINKS } from '@/lib/legal/seller'

const linkClass =
  'text-enunas-purple underline underline-offset-2 hover:no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-enunas-purple'

interface Props {
  price: OrderPrice
  /** Shown, and marked as expected, while there is no order to price yet. */
  estimate: number
}

function totalText(price: OrderPrice, estimate: number): string {
  switch (price.kind) {
    case 'none': return formatEuro(estimate)
    case 'loading': return 'wird berechnet …'
    case 'failed': return 'nicht verfügbar'
    case 'final': return formatEuro(price.preview.total)
    default: {
      const _exhaustive: never = price
      return _exhaustive
    }
  }
}

/** What the customer must see directly before ordering (§ 312j Abs. 2 BGB): total, delivery, rights. */
export default function OrderNotice({ price, estimate }: Props) {
  return (
    <div className="space-y-2 font-league-spartan text-[12px] leading-relaxed text-enunas-gray-dark">
      <p className="flex items-baseline justify-between gap-4 text-sm text-enunas-black">
        <span>{price.kind === 'final' ? 'Gesamtpreis inkl. MwSt. und Versand' : 'Voraussichtlicher Gesamtpreis'}</span>
        <span className="flex-shrink-0 tabular-nums">{totalText(price, estimate)}</span>
      </p>
      {price.kind === 'final' && price.refusedCode && (
        <p role="status" className="text-enunas-error">
          Der Gutscheincode „{price.refusedCode}“ wurde nicht angenommen. Der Gesamtpreis ist ohne Rabatt.
        </p>
      )}
      {price.kind === 'none' && (
        <p>Den endgültigen Gesamtpreis siehst du hier, sobald du angemeldet bist und eine Lieferadresse gewählt hast.</p>
      )}
      <p>
        Material und Lieferzeit jedes Artikels stehen in der Bestellübersicht. Wir liefern nur innerhalb
        Deutschlands. Die Lieferzeit beginnt am Tag nach Erhalt der Auftragsbestätigung. Bei Banküberweisung
        beginnt sie am Tag nach dem Eingang deines Geldes. Erst dann bekommt die Marke deine Bestellung. Bis dahin legen wir
        die Artikel für dich zurück.
      </p>
      <p>
        Du kannst die Bestellung innerhalb von 14 Tagen nach Erhalt der letzten Ware widerrufen. Die Kosten der
        Rücksendung trägst du. Alles dazu steht in der{' '}
        <Link href={LEGAL_LINKS.withdrawalInstruction} target="_blank" className={linkClass}>Widerrufsbelehrung</Link>.
        Es gelten unsere <Link href={LEGAL_LINKS.terms} target="_blank" className={linkClass}>AGB</Link>. Wie wir
        deine Daten verarbeiten, steht in der{' '}
        <Link href={LEGAL_LINKS.privacy} target="_blank" className={linkClass}>Datenschutzerklärung</Link>.
      </p>
    </div>
  )
}
