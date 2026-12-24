import type { ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { berlinMonth, lastMonths, totalsRange, type OverviewMonth, type Totals } from '@/lib/business'
import { yearToDate } from '@/lib/platformRevenue'
import { KPICell, SectionCard, fmtEur } from './shared'
import type { Loadable } from './usePlatformFigures'

const AXIS = { fontSize: 12, fill: '#6B6B6B', fontFamily: 'var(--font-league-spartan)' }

export const NOT_AVAILABLE = 'nicht verfügbar'

/** A backend amount as text. A failed request is never shown as 0,00 €. */
export function amountText<T>(source: Loadable<T>, pick: (data: T) => number | undefined): string {
  if (source.kind === 'loading') return '…'
  const amount = source.kind === 'ready' ? pick(source.data) : undefined
  return amount === undefined ? NOT_AVAILABLE : fmtEur(amount)
}

const monthName = (month: string, style: 'long' | 'short') =>
  new Date(`${month}-01T12:00:00`).toLocaleDateString('de-DE', { month: style })

function Figures({ title, action, note, children }: { title: string; action?: ReactNode; note: string; children: ReactNode }) {
  return (
    <SectionCard title={title} action={action}>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-[#E8E8E8] border-b border-[#E8E8E8]">{children}</div>
      <p className="px-4 sm:px-6 py-4 text-[13px] leading-snug text-[#6B6B6B]">{note}</p>
    </SectionCard>
  )
}

function MonthChart({ title, name, data }: { title: string; name: string; data: { month: string; value: number }[] }) {
  return (
    <SectionCard title={title}>
      <div className="px-4 sm:px-6 py-5">
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={data} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="#EFEFEA" vertical={false} />
            <XAxis dataKey="month" tick={AXIS} tickLine={false} axisLine={false} />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} width={56} tickFormatter={v => `€ ${v}`} />
            <Tooltip formatter={v => [fmtEur(Number(v)), name]} cursor={{ fill: 'rgba(55,14,77,0.05)' }} />
            <Bar dataKey="value" fill="#370E4D" maxBarSize={48} animationEasing="ease-out" animationDuration={800} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </SectionCard>
  )
}

/** Sales of the platform and what Enunas itself earns, straight from the ledger. */
export default function PlatformFigures({ months, totals, today, note, onDetails }: {
  months: Loadable<OverviewMonth[]>
  totals: Loadable<Totals>
  /** undefined when the orders could not be loaded. */
  today: { amount: string; orders: string } | undefined
  /** Extra remark about what the figure of today counts. */
  note?: string
  onDetails: () => void
}) {
  const current = berlinMonth()
  const year = current.slice(0, 4)
  const commissionOf = (month: string) => amountText(months, rows => rows.find(m => m.month === month)?.commission)
  const yearMonths = months.kind === 'ready' ? months.data.filter(m => m.month.startsWith(year)) : []
  const range = totals.kind === 'ready' ? totalsRange(totals.data.start, totals.data.through) : undefined

  return (
    <>
      <Figures
        title="Umsatz"
        note={`Inkl. USt und Versand, größtenteils Geld der Marken. Nur bezahlte Bestellungen, Erstattungen sind abgezogen.${note ? ` ${note}` : ''}`}
      >
        <KPICell label="Gesamtumsatz" value={amountText(totals, t => t.sales)} sub={range} />
        <KPICell label={`Umsatz ${year}`} value={amountText(months, rows => yearToDate(rows, current).sales)} sub="seit 1. Januar" />
        <KPICell label="Heute" value={today?.amount ?? NOT_AVAILABLE} sub={today?.orders} />
      </Figures>
      <Figures
        title="Provision von Enunas"
        note="Ohne USt. Erstattungen sind abgezogen, ausgeschlossene Bestellungen zählen nicht mit."
        action={
          <button type="button" onClick={onDetails} className="group flex items-center gap-2 text-[13px] text-[#370E4D]">
            Details in Geschäftszahlen
            <ArrowRight aria-hidden strokeWidth={1.5} className="w-4 h-4 transition-transform duration-300 ease-out-expo group-hover:translate-x-1" />
          </button>
        }
      >
        <KPICell accent label={`Provision (netto) im ${monthName(current, 'long')}`} value={commissionOf(current)}
          sub={`Vormonat: ${commissionOf(lastMonths(current, 2).from)}`} />
        <KPICell label={`Provision (netto) ${year}`} value={amountText(months, rows => yearToDate(rows, current).commission)} sub="seit 1. Januar" />
        <KPICell label="Provision (netto) gesamt" value={amountText(totals, t => t.commission)} sub={range} />
      </Figures>
      {yearMonths.length > 0 && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          <MonthChart title={`Umsatz ${year} nach Monat`} name="Umsatz" data={yearMonths.map(m => ({ month: monthName(m.month, 'short'), value: m.sales }))} />
          <MonthChart title={`Provision ${year} nach Monat`} name="Provision (netto)" data={yearMonths.map(m => ({ month: monthName(m.month, 'short'), value: m.commission }))} />
        </div>
      )}
    </>
  )
}
