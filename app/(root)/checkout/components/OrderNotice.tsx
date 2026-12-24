import Link from 'next/link'
import RetryLink from '@/components/RetryLink'
import { formatEuro } from '@/lib/format'
import { LEGAL_LINKS } from '@/lib/legal/seller'

const linkClass =
  'text-enunas-purple underline underline-offset-2 hover:no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-enunas-purple'

/** Only 'final' is the backend's price for exactly this order; nothing else may be ordered. */
export type OrderPrice =
  | { kind: 'estimate'; total: number }
  | { kind: 'loading' }
  | { kind: 'failed'; reason: string }
  | { kind: 'final'; total: number }

interface Props {
  price: OrderPrice
  onRetryPrice: () => void
}

function Total({ price, onRetryPrice }: Props) {
  if (price.kind === 'failed') {
    return (
      <p role="alert" className="text-enunas-error">
        Wir konnten den Gesamtpreis nicht berechnen. {price.reason}{' '}
        <RetryLink label="Gesamtpreis erneut berechnen" onClick={onRetryPrice} />
      </p>
    )
  }
  return (
    <>
      <p className="flex items-baseline justify-between gap-4 text-sm text-enunas-black">
        <span>{price.kind === 'final' ? 'Gesamtpreis inkl. MwSt. und Versand' : 'Voraussichtlicher Gesamtpreis'}</span>
        <span className="flex-shrink-0 tabular-nums">{price.kind === 'loading' ? 'wird berechnet …' : formatEuro(price.total)}</span>
      </p>
      {price.kind === 'estimate' && (
        <p>Den endgültigen Gesamtpreis siehst du hier, sobald du angemeldet bist und eine Lieferadresse gewählt hast.</p>
      )}
    </>
  )
}

/** What the customer must see directly before ordering (§ 312j Abs. 2 BGB): total, delivery, rights. */
export default function OrderNotice({ price, onRetryPrice }: Props) {
  return (
    <div className="space-y-2 font-league-spartan text-[12px] leading-relaxed text-enunas-gray-dark">
      <Total price={price} onRetryPrice={onRetryPrice} />
      <p>
        Material und Lieferzeit jedes Artikels stehen in der Bestellübersicht. Wir liefern nur innerhalb
        Deutschlands. Die Lieferzeit beginnt am Tag nach deiner Bestellung. Bei Banküberweisung beginnt sie am
        Tag nach dem Eingang deines Geldes. Erst dann bekommt die Marke deine Bestellung. Bis dahin legen wir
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
