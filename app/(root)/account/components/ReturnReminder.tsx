'use client'

import type { ReturnAwaitingShipment } from '@/lib/returnShipment'

/** Account overview: open returns the customer still has to add a tracking number to. */
export default function ReturnReminder({
  returns, onOpen,
}: {
  returns: ReturnAwaitingShipment[]
  onOpen: (returnNumber: string) => void
}) {
  if (returns.length === 0) return null

  return (
    <section className="mb-10 bg-enunas-off-white px-6 py-5 md:px-7 animate-fade-in">
      <p className="font-league-spartan text-[11px] tracking-[0.2em] uppercase text-enunas-gray-medium mb-3">
        {returns.length === 1 ? 'Offene Retoure' : `${returns.length} offene Retouren`}
      </p>
      <ul className="space-y-4">
        {returns.map((r) => (
          <li key={r.returnNumber} className="flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between lg:gap-8">
            <div>
              <p className="font-league-spartan text-sm text-enunas-black">
                Sendungsnummer fehlt für <span className="font-mono">{r.returnNumber}</span>
                <span className="block lg:inline text-enunas-gray-medium">
                  <span className="hidden lg:inline">{' · '}</span>{r.brandName}
                </span>
              </p>
              <p className="font-league-spartan text-xs text-enunas-gray-dark leading-relaxed mt-1">
                {r.postageEligible
                  ? 'Trag sie nach dem Versand ein — zusammen mit deinen Versandkosten, die wir dir erstatten.'
                  : 'Trag sie nach dem Versand ein, damit wir dein Paket nachverfolgen können.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpen(r.returnNumber)}
              className="link-animated self-start lg:self-auto shrink-0 font-league-spartan text-[11px] tracking-[0.2em] uppercase text-enunas-purple hover:text-enunas-purple-light transition-colors duration-300"
            >
              Sendungsnummer eintragen →
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
