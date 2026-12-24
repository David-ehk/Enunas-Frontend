import { useMemo, useState } from 'react'
import {
  ResponsiveContainer, LineChart, Line, BarChart, Bar,
  XAxis, YAxis, Tooltip, CartesianGrid,
} from 'recharts'
import { berlinDayOf, lastBerlinDays, saleAmount, sumSales } from '@/lib/platformRevenue'
import type { ApiOrder } from '@/types/api'
import { KPICell, SectionCard, fmtEur, orderCount } from './shared'
import { useCountedSales } from './usePlatformFigures'

const PURPLE = '#370E4D'
const AXIS = { fontSize: 12, fill: '#6B6B6B', fontFamily: 'var(--font-league-spartan)' }

const CustomTooltip = ({ active, payload, label }: {
  active?: boolean; payload?: { value: number; name: string }[]; label?: string
}) => {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-white border border-[#EBEBEB] rounded-xl shadow-[0_4px_20px_rgba(0,0,0,0.08)] px-3.5 py-2.5">
      <p className="text-[#6B6B6B] mb-1.5 text-[12px] uppercase tracking-[0.08em]"
        style={{ fontFamily: 'var(--font-league-spartan)' }}>{label}</p>
      {payload.map(p => (
        <div key={p.name} className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full" style={{ background: PURPLE }} />
          <span className="text-[13px] text-[#0A0A0A] font-medium">
            {typeof p.value === 'number' && p.name === 'Umsatz' ? fmtEur(p.value) : p.value}
          </span>
        </div>
      ))}
    </div>
  )
}

/** Sales of the last 7 and 30 days, today included. */
export default function SalesLast30Days({ orders }: { orders: ApiOrder[] | null }) {
  const [days] = useState(() => lastBerlinDays(30))
  const { sales, note } = useCountedSales(orders, days[0])
  if (!sales) return <p className="text-[13px] text-[#6B6B6B]">Umsatz der letzten 30 Tage: nicht verfügbar.</p>
  return <SalesFigures days={days} sales={sales} note={note} />
}

function SalesFigures({ days, sales, note }: { days: string[]; sales: ApiOrder[]; note: string }) {
  const trend = useMemo(() => days.map(day => {
    const daySales = sales.filter(o => berlinDayOf(o.createdAt) === day)
    return {
      date: `${day.slice(8)}.${day.slice(5, 7)}.`,
      Umsatz: sumSales(daySales),
      Bestellungen: daySales.length,
      orders: daySales,
    }
  }), [days, sales])

  const sales30d = trend.flatMap(d => d.orders)
  const sales7d = trend.slice(-7).flatMap(d => d.orders)
  // Refunded orders bring no money, so they do not pull the average down either.
  const kept = sales30d.filter(o => saleAmount(o) > 0).length

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-[#E8E8E8] border border-[#E8E8E8]">
          <KPICell label="7 Tage" value={fmtEur(sumSales(sales7d))} sub={orderCount(sales7d.length)} />
          <KPICell label="30 Tage" value={fmtEur(sumSales(sales30d))} sub={orderCount(sales30d.length)} />
          <KPICell label="Ø Bestellwert, 30 Tage" value={kept > 0 ? fmtEur(sumSales(sales30d) / kept) : '–'} sub="nach Erstattungen" />
        </div>
        <p className="text-[13px] leading-snug text-[#6B6B6B]">
          Umsatz inkl. USt und Versand, nur bezahlte Bestellungen. Stornierte zählen nicht, Erstattungen sind am Tag der Bestellung abgezogen.
          {note && ` ${note}`}
        </p>
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-4">
        <SectionCard title="Umsatz, letzte 30 Tage">
          <div className="px-4 sm:px-6 py-5">
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={trend} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#EFEFEA" vertical={false} />
                <XAxis dataKey="date" tick={AXIS} tickLine={false} axisLine={false} interval={6} />
                <YAxis tick={AXIS} tickLine={false} axisLine={false} width={52} tickFormatter={v => `€ ${v}`} />
                <Tooltip content={<CustomTooltip />} />
                <Line type="monotone" dataKey="Umsatz" stroke={PURPLE} strokeWidth={2} dot={false} activeDot={{ r: 4, fill: PURPLE, strokeWidth: 0 }} animationEasing="ease-out" animationDuration={800} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
        <SectionCard title="Bestellungen pro Tag">
          <div className="px-4 sm:px-6 py-5">
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={trend} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#EFEFEA" vertical={false} />
                <XAxis dataKey="date" tick={AXIS} tickLine={false} axisLine={false} interval={9} />
                <YAxis tick={AXIS} tickLine={false} axisLine={false} width={28} allowDecimals={false} />
                <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(55,14,77,0.05)' }} />
                <Bar dataKey="Bestellungen" fill={PURPLE} animationEasing="ease-out" animationDuration={800} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>
    </div>
  )
}
