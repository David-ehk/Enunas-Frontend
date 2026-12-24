import { ArrowRight } from 'lucide-react'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { berlinMonth, lastMonths, totalsRange, type OverviewMonth, type Totals } from '@/lib/business'
import { KPICell, KPIGrid, SectionCard, fmtEur } from './shared'
import type { Loadable } from './usePlatformFigures'

const AXIS = { fontSize: 12, fill: '#6B6B6B', fontFamily: 'var(--font-league-spartan)' }

/** A backend amount as text. A failed request is never shown as 0,00 €. */
export function amountText<T>(source: Loadable<T>, pick: (data: T) => number | undefined): string {
  if (source.kind === 'loading') return '…'
  const amount = source.kind === 'ready' ? pick(source.data) : undefined
  return amount === undefined ? 'nicht verfügbar' : fmtEur(amount)
}

const monthName = (month: string, style: 'long' | 'short') =>
  new Date(`${month}-01T12:00:00`).toLocaleDateString('de-DE', { month: style })

/** What Enunas itself earns, straight from the ledger. Nothing is calculated here. */
export default function CommissionSection({ months, totals, onDetails }: {
  months: Loadable<OverviewMonth[]>
  totals: Loadable<Totals>
  onDetails: () => void
}) {
  const current = berlinMonth()
  const previous = lastMonths(current, 2).from
  const of = (month: string, figure: 'commission' | 'sales') =>
    amountText(months, rows => rows.find(m => m.month === month)?.[figure])

  return (
    <SectionCard
      title="Provision von Enunas"
      action={
        <button type="button" onClick={onDetails} className="group flex items-center gap-2 text-[13px] text-[#370E4D]">
          Details in Geschäftszahlen
          <ArrowRight aria-hidden strokeWidth={1.5} className="w-4 h-4 transition-transform duration-300 ease-out-expo group-hover:translate-x-1" />
        </button>
      }
    >
      <KPIGrid>
        <KPICell accent label={`Provision (netto) im ${monthName(current, 'long')}`} value={of(current, 'commission')} sub={`Vormonat: ${of(previous, 'commission')}`} />
        <KPICell label="Provision (netto) gesamt" value={amountText(totals, t => t.commission)}
          sub={totals.kind === 'ready' ? totalsRange(totals.data.start, totals.data.through) : undefined} />
        <KPICell label={`Umsatz im ${monthName(current, 'long')}`} value={of(current, 'sales')} sub={`Vormonat: ${of(previous, 'sales')}`} />
        <KPICell label="Gesamtumsatz" value={amountText(totals, t => t.sales)} sub="größtenteils Geld der Marken" />
      </KPIGrid>
      {months.kind === 'ready' && (
        <div className="px-4 sm:px-6 pt-5">
          <p className="mb-3 text-[13px] text-[#6B6B6B]">Provision (netto) je Monat</p>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={months.data.map(m => ({ name: monthName(m.month, 'short'), commission: m.commission }))} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="#EFEFEA" vertical={false} />
              <XAxis dataKey="name" tick={AXIS} tickLine={false} axisLine={false} />
              <YAxis tick={AXIS} tickLine={false} axisLine={false} width={52} tickFormatter={v => `€ ${v}`} />
              <Tooltip formatter={v => [fmtEur(Number(v)), 'Provision (netto)']} cursor={{ fill: 'rgba(55,14,77,0.05)' }} />
              <Bar dataKey="commission" fill="#370E4D" maxBarSize={56} animationEasing="ease-out" animationDuration={800} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      <p className="px-4 sm:px-6 py-4 text-[13px] leading-snug text-[#6B6B6B]">
        Provision ohne USt, Umsatz inkl. USt und Versand. Erstattungen sind schon abgezogen, ausgeschlossene Bestellungen zählen nicht mit.
      </p>
    </SectionCard>
  )
}
