import Link from 'next/link'
import { formatEuro } from '@/lib/format'
import { LEGAL_LINKS } from '@/lib/legal/seller'

const linkClass =
  'text-enunas-purple underline underline-offset-2 hover:no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-enunas-purple'

/** What the customer must see directly before ordering (§ 312j Abs. 2 BGB): total, delivery, rights. */
export default function OrderNotice({ total }: { total: number }) {
  return (
    <div className="space-y-2 font-league-spartan text-[12px] leading-relaxed text-enunas-gray-dark">
      <p className="flex items-baseline justify-between gap-4 text-sm text-enunas-black">
        <span>Gesamtpreis inkl. MwSt. und Versand</span>
        <span className="tabular-nums">{formatEuro(total)}</span>
      </p>
      <p>
        Material und Lieferzeit jedes Artikels stehen in der Bestellübersicht. Wir liefern nur innerhalb
        Deutschlands. Die Lieferzeit beginnt am Tag nach deiner Bestellung, bei Banküberweisung am Tag
        nach deinem Zahlungsauftrag an die Bank.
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
