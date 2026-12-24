'use client'

import { useMemo, useState } from 'react'
import {
  ResponsiveContainer, LineChart, Line, BarChart, Bar,
  XAxis, YAxis, Tooltip, CartesianGrid,
} from 'recharts'
import { PageHeader, KPIGrid, KPICell, HealthBar, SectionCard, fmtEur, StatusBadge } from './shared'
import type { AdminBrand, AdminCustomer, AdminApiProduct, ApiOrder } from '@/types/api'
import { ArrowRight, Search, X } from 'lucide-react'
import { isProductLive } from '@/lib/product'
import { awaitsApproval } from '@/lib/brandStatus'
import { berlinMonth } from '@/lib/business'
import { countedSales, saleAmount, sumSales } from '@/lib/platformRevenue'
import CommissionSection from './CommissionSection'
import { usePlatformFigures } from './usePlatformFigures'

interface Props {
  orders: ApiOrder[]
  brands: AdminBrand[]
  products: AdminApiProduct[]
  customers: AdminCustomer[]
  /** Open payment alerts. */
  alerts: number
  onNavigate: (tab: 'brands' | 'products' | 'returns' | 'alerts' | 'business') => void
}

// Presentational helpers — hoisted to module scope so they aren't recreated on every
// render of Overview (react-hooks/static-components).
function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return <SectionCard title={title}><div className="px-4 sm:px-6 py-5">{children}</div></SectionCard>
}

function ResultSection({ label, count, children }: { label: string; count: number; children: React.ReactNode }) {
  return (
    <div>
      <div className="px-4 py-2 flex items-center gap-2" style={{ borderBottom: '1px solid #F5F5F0' }}>
        <span className="text-[12px] uppercase tracking-[0.06em] font-medium text-[#6B6B6B]"
          style={{ fontFamily: 'var(--font-league-spartan)' }}>{label}</span>
        <span className="text-[12px] font-medium text-[#767676] bg-[#F5F5F0] rounded-full px-1.5 py-0.5">{count}</span>
      </div>
      {children}
    </div>
  )
}

function ResultRow({ primary, secondary, badge, mono }: {
  primary: string; secondary?: string; badge?: string; mono?: string
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-2.5 hover:bg-[#FAFAF8] transition-colors duration-100 cursor-default"
      style={{ borderBottom: '1px solid #F9F9F6' }}>
      <div className="flex-1 min-w-0">
        <p className="text-[13px] font-medium text-[#0A0A0A] truncate" style={{ fontFamily: 'var(--font-league-spartan)' }}>{primary}</p>
        {secondary && <p className="text-[12px] text-[#6B6B6B] truncate mt-0.5" style={{ fontFamily: 'var(--font-league-spartan)' }}>{secondary}</p>}
      </div>
      {mono && <span className="font-mono text-[12px] text-[#6B6B6B] shrink-0">{mono}</span>}
      {badge && <StatusBadge status={badge} />}
    </div>
  )
}

function dayKey(iso: string) { return iso?.slice(0, 10) ?? '' }
function last30() {
  return Array.from({ length: 30 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (29 - i)); return d.toISOString().slice(0, 10)
  })
}
function isToday(iso: string) { return dayKey(iso) === new Date().toISOString().slice(0, 10) }
function inLast(iso: string, days: number) { return new Date(iso) >= new Date(Date.now() - days * 86400000) }
const orderCount = (n: number) => `${n} Bestellung${n === 1 ? '' : 'en'}`
const NONE_EXCLUDED: ReadonlySet<string> = new Set()

function relativeTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime()
  const min = Math.floor(diff / 60000), hr = Math.floor(diff / 3600000), day = Math.floor(diff / 86400000)
  if (min < 1) return 'gerade'
  if (min < 60) return `${min} Min.`
  if (hr < 24) return `${hr} Std.`
  if (day < 7) return `${day}d`
  return new Date(iso).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })
}

const PURPLE = '#370E4D'
const AXIS = { fontSize: 12, fill: '#6B6B6B', fontFamily: 'var(--font-league-spartan)' }

const ORDER_EVENT: Record<string, { title: string; dot: string }> = {
  PENDING:          { title: 'Neue Bestellung',     dot: '#7A5C1E' },
  PAID:             { title: 'Zahlung eingegangen', dot: '#1A5A3C' },
  PROCESSING:       { title: 'In Bearbeitung',      dot: '#7A5C1E' },
  SHIPPED:          { title: 'Versandt',            dot: '#370E4D' },
  DELIVERED:        { title: 'Zugestellt',          dot: '#1A5A3C' },
  CANCELLED:        { title: 'Storniert',           dot: '#8B1E3F' },
  REFUNDED:         { title: 'Erstattet',           dot: '#9B9B9B' },
  RETURN_REQUESTED: { title: 'Rückgabe beantragt',  dot: '#C05C1E' },
  RETURN_APPROVED:  { title: 'Rückgabe genehmigt',  dot: '#0284C7' },
}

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

export default function Overview({ orders, brands, products, customers, alerts, onNavigate }: Props) {
  const days = last30()
  const [searchQuery, setSearchQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)

  const { months, totals, excludedIds } = usePlatformFigures()
  const excluded = excludedIds.kind === 'ready' ? excludedIds.data : NONE_EXCLUDED
  const sales = useMemo(() => countedSales(orders, excluded), [orders, excluded])

  // ── Trend chart data ──
  const trendData = useMemo(() => days.map(date => {
    const dayOrders = sales.filter(o => dayKey(o.createdAt) === date)
    return {
      date: date.slice(5).replace('-', '/'),
      Umsatz: sumSales(dayOrders),
      Bestellungen: dayOrders.length,
    }
  }), [sales, days])

  // ── KPI values ──
  const salesToday = sales.filter(o => isToday(o.createdAt))
  const sales7d    = sales.filter(o => inLast(o.createdAt, 7))
  const sales30d   = sales.filter(o => inLast(o.createdAt, 30))
  const revenue30d = sumSales(sales30d)
  const openOrders   = orders.filter(o => ['PENDING', 'PROCESSING', 'PAID'].includes(o.status)).length
  const returns      = orders.filter(o => o.status === 'RETURN_REQUESTED').length
  const pendingBrands   = brands.filter(b => awaitsApproval(b.status)).length
  const pendingProducts = products.filter(p => p.status === 'PENDING').length
  const activeBrands    = brands.filter(b => ['APPROVED', 'ACTIVE'].includes(b.status)).length
  const activeCustomers = customers.filter(c => c.status !== 'SUSPENDED' && c.status !== 'DEACTIVATED').length
  // Refunded orders bring no money, so they do not pull the average down either.
  const keptSales30d = sales30d.filter(o => saleAmount(o) > 0).length
  const aov = keptSales30d > 0 ? revenue30d / keptSales30d : 0
  const approvedProducts = products.filter(p => isProductLive(p.status)).length
  const deliveredOrders  = orders.filter(o => o.status === 'DELIVERED').length
  const orders30d        = orders.filter(o => inLast(o.createdAt, 30)).length
  const brandHealthPct   = brands.length   > 0 ? Math.round(activeBrands / brands.length * 100) : 0
  const productHealthPct = products.length > 0 ? Math.round(approvedProducts / products.length * 100) : 0
  const orderFulfillPct  = orders.length   > 0 ? Math.round(deliveredOrders / orders.length * 100) : 0
  const activityPct      = Math.min(100, Math.round(orders30d / Math.max(orders.length, 1) * 100))

  // ── MTD revenue per brand ──
  const mtdRevenueByBrand = useMemo(() => {
    const month = months.kind === 'ready' ? months.data.find(m => m.month === berlinMonth()) : undefined
    return Object.fromEntries((month?.brands ?? []).map(b => [b.brandName, Math.max(0, b.sales)]))
  }, [months])

  const tasks = [
    { id: 'brands' as const,   count: pendingBrands,   label: 'Marken warten auf Freigabe' },
    { id: 'products' as const, count: pendingProducts, label: 'Produkte warten auf Freigabe' },
    { id: 'returns' as const,  count: returns,         label: 'Rückgabeanfragen offen' },
    { id: 'alerts' as const,   count: alerts,          label: 'Zahlungswarnungen offen' },
  ]

  const currentMonthLabel = new Date().toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })

  const rankedBrands = useMemo(() =>
    [...brands]
      .sort((a, b) => {
        const ra = mtdRevenueByBrand[a.brandName] ?? 0
        const rb = mtdRevenueByBrand[b.brandName] ?? 0
        if (ra !== rb) return rb - ra
        return (b.productsCount ?? 0) - (a.productsCount ?? 0)
      })
      .slice(0, 8)
  , [brands, mtdRevenueByBrand])

  const hasMtdRevenue = Object.values(mtdRevenueByBrand).some(v => v > 0)
  const maxBrandVal = Math.max(
    ...rankedBrands.map(b => hasMtdRevenue ? (mtdRevenueByBrand[b.brandName] ?? 0) : (b.productsCount ?? 0)),
    1,
  )

  // ── Activity feed ──
  const activityEvents = useMemo(() => {
    type AEvent = { id: string; title: string; sub: string; at: string; dot: string }
    const events: AEvent[] = []
    orders.slice().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 15)
      .forEach(o => {
        const ev = ORDER_EVENT[o.status] ?? { title: 'Bestellung', dot: '#9B9B9B' }
        events.push({ id: `order-${o.id}`, title: ev.title, sub: `#${String(o.id).slice(0, 8).toUpperCase()} · ${fmtEur(o.total ?? o.totalAmount)}`, at: o.createdAt, dot: ev.dot })
      })
    brands.filter(b => b.createdAt).sort((a, b) => new Date(b.createdAt!).getTime() - new Date(a.createdAt!).getTime()).slice(0, 6)
      .forEach(b => {
        const isActive = ['APPROVED', 'ACTIVE'].includes(b.status)
        const waits = awaitsApproval(b.status)
        events.push({ id: `brand-${b.id}`, title: waits ? 'Marke beantragt' : isActive ? 'Marke aktiv' : b.status === 'REJECTED' ? 'Marke abgelehnt' : 'Marke gesperrt', sub: b.brandName, at: b.createdAt!, dot: waits ? '#7A5C1E' : isActive ? '#1A5A3C' : '#8B1E3F' })
      })
    products.slice().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 6)
      .forEach(p => {
        // ACTIVE is the backend's resting state for a published product — only REJECTED is a
        // rejection. Anything else (ARCHIVED/HIDDEN) gets a neutral label, never "abgelehnt".
        const live = isProductLive(p.status)
        const title = p.status === 'PENDING' ? 'Produkt eingereicht'
          : live ? 'Produkt freigegeben'
          : p.status === 'REJECTED' ? 'Produkt abgelehnt'
          : p.status === 'ARCHIVED' ? 'Produkt archiviert'
          : p.status === 'HIDDEN' ? 'Produkt ausgeblendet'
          : 'Produkt aktualisiert'
        events.push({ id: `product-${p.id}`, title, sub: p.name.length > 32 ? p.name.slice(0, 30) + '…' : p.name, at: p.createdAt, dot: p.status === 'PENDING' ? '#7A5C1E' : live ? '#1A5A3C' : '#8B1E3F' })
      })
    return events.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()).slice(0, 18)
  }, [orders, brands, products])

  // ── Global search ──
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (q.length < 2) return null
    const matchBrands = brands.filter(b =>
      b.brandName.toLowerCase().includes(q) || (b.email ?? b.userEmail ?? b.contactEmail ?? '').toLowerCase().includes(q)
    ).slice(0, 4)
    const matchProducts = products.filter(p =>
      p.name.toLowerCase().includes(q) ||
      p.brandName.toLowerCase().includes(q) ||
      (p.sku ?? '').toLowerCase().includes(q)
    ).slice(0, 4)
    const matchOrders = orders.filter(o =>
      String(o.id).toLowerCase().includes(q) ||
      o.status.toLowerCase().includes(q) ||
      fmtEur(o.total ?? o.totalAmount).includes(q)
    ).slice(0, 4)
    const matchCustomers = customers.filter(c =>
      `${c.firstName} ${c.lastName}`.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q)
    ).slice(0, 4)
    const total = matchBrands.length + matchProducts.length + matchOrders.length + matchCustomers.length
    return { matchBrands, matchProducts, matchOrders, matchCustomers, total }
  }, [searchQuery, brands, products, orders, customers])

  return (
    <div className="space-y-6">

      <PageHeader
        sub={new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
        joined title="Plattform"
        italicTitle="übersicht."
      />

      {/* ── Global Search ── */}
      <div className="relative">
        <div
          className="flex items-center gap-3 bg-white rounded-xl px-4 py-3 transition-all duration-200"
          style={{
            border: searchOpen ? '1px solid rgba(55,14,77,0.3)' : '1px solid #E8E8E8',
            boxShadow: searchOpen ? '0 0 0 3px rgba(55,14,77,0.06)' : 'none',
          }}
        >
          <Search className="w-4 h-4 shrink-0" style={{ color: searchOpen ? '#370E4D' : '#6B6B6B' }} />
          <input
            type="text"
            placeholder="Marken, Produkte, Bestellungen, Kunden durchsuchen…"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            onFocus={() => setSearchOpen(true)}
            onBlur={() => setTimeout(() => setSearchOpen(false), 160)}
            className="flex-1 bg-transparent focus:outline-none text-[14px] text-[#0A0A0A] placeholder:text-[#767676]"
            style={{ fontFamily: 'var(--font-league-spartan)' }}
          />
          {searchQuery ? (
            <button
              onMouseDown={e => { e.preventDefault(); setSearchQuery('') }}
              className="shrink-0 text-[#767676] hover:text-[#6B6B6B] transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : null}
        </div>

        {/* Results panel */}
        {searchOpen && searchResults && (
          <div
            className="absolute top-full left-0 right-0 mt-2 bg-white rounded-xl overflow-hidden z-50"
            style={{ border: '1px solid #E8E8E8', boxShadow: '0 8px 32px rgba(0,0,0,0.1)' }}
          >
            {searchResults.total === 0 ? (
              <div className="px-4 py-5 text-center">
                <p className="text-[13px] text-[#6B6B6B]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                  Keine Ergebnisse für &ldquo;{searchQuery}&rdquo;
                </p>
              </div>
            ) : (
              <>
                {searchResults.matchBrands.length > 0 && (
                  <ResultSection label="Marken" count={searchResults.matchBrands.length}>
                    {searchResults.matchBrands.map(b => (
                      <ResultRow key={b.id} primary={b.brandName} secondary={b.email ?? b.userEmail ?? b.contactEmail ?? '—'} badge={b.status} />
                    ))}
                  </ResultSection>
                )}
                {searchResults.matchProducts.length > 0 && (
                  <ResultSection label="Produkte" count={searchResults.matchProducts.length}>
                    {searchResults.matchProducts.map(p => (
                      <ResultRow key={p.id} primary={p.name} secondary={p.brandName} mono={p.sku} badge={p.status} />
                    ))}
                  </ResultSection>
                )}
                {searchResults.matchOrders.length > 0 && (
                  <ResultSection label="Bestellungen" count={searchResults.matchOrders.length}>
                    {searchResults.matchOrders.map(o => (
                      <ResultRow
                        key={o.id}
                        primary={`#${String(o.id).slice(0, 8).toUpperCase()}`}
                        secondary={new Date(o.createdAt).toLocaleDateString('de-DE')}
                        mono={fmtEur(o.total ?? o.totalAmount)}
                        badge={o.status}
                      />
                    ))}
                  </ResultSection>
                )}
                {searchResults.matchCustomers.length > 0 && (
                  <ResultSection label="Kunden" count={searchResults.matchCustomers.length}>
                    {searchResults.matchCustomers.map(c => (
                      <ResultRow key={c.id} primary={`${c.firstName} ${c.lastName}`} secondary={c.email} badge={c.status} />
                    ))}
                  </ResultSection>
                )}
                <div className="px-4 py-2 bg-[#FAFAF8]" style={{ borderTop: '1px solid #F0F0EB' }}>
                  <p className="text-[12px] uppercase tracking-[0.1em] text-[#767676]"
                    style={{ fontFamily: 'var(--font-league-spartan)' }}>
                    {searchResults.total} Ergebnis{searchResults.total !== 1 ? 'se' : ''} gefunden
                  </p>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* ── Open tasks ── */}
      <section aria-label="Zu erledigen" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-px bg-[#E8E8E8] border border-[#E8E8E8]">
        {tasks.map(t => (
          <button key={t.id} type="button" onClick={() => onNavigate(t.id)}
            className="group flex items-center gap-4 bg-white px-4 sm:px-6 py-4 text-left transition-colors duration-200 hover:bg-[#FAFAF8]">
            <span className="min-w-8 leading-none" style={{ fontFamily: 'var(--font-cormorant)', fontSize: 32, fontWeight: 500, color: t.count > 0 ? '#370E4D' : '#767676' }}>{t.count}</span>
            <span className="flex-1 text-[14px] leading-snug text-[#0A0A0A]">{t.label}</span>
            <ArrowRight aria-hidden strokeWidth={1.5} className="w-4 h-4 text-[#6B6B6B] transition-transform duration-300 ease-out-expo group-hover:translate-x-1" />
          </button>
        ))}
      </section>

      {/* ── Revenue ── */}
      <CommissionSection months={months} totals={totals} onDetails={() => onNavigate('business')} />

      <div className="space-y-2">
        <KPIGrid>
          <KPICell label="Heute"   value={fmtEur(sumSales(salesToday))} sub={orderCount(salesToday.length)} />
          <KPICell label="7 Tage"  value={fmtEur(sumSales(sales7d))}    sub={orderCount(sales7d.length)} />
          <KPICell label="30 Tage" value={fmtEur(revenue30d)}           sub={orderCount(sales30d.length)} />
          <KPICell label="Ø Bestellwert, 30 Tage" value={keptSales30d > 0 ? fmtEur(aov) : '–'} sub="nach Erstattungen" />
        </KPIGrid>
        <p className="text-[13px] leading-snug text-[#6B6B6B]">
          Umsatz inkl. USt und Versand, nur bezahlte Bestellungen. Stornierte zählen nicht, Erstattungen sind am Tag der Bestellung abgezogen.
          {excludedIds.kind === 'failed' && ' Ausgeschlossene Testbestellungen konnten nicht geladen werden und sind hier evtl. enthalten.'}
        </p>
      </div>

      {/* ── Charts ── */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-4">
        <ChartCard title="Umsatz, letzte 30 Tage">
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={trendData} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="#EFEFEA" vertical={false} />
              <XAxis dataKey="date" tick={AXIS} tickLine={false} axisLine={false} interval={6} />
              <YAxis tick={AXIS} tickLine={false} axisLine={false} width={52} tickFormatter={v => `€ ${v}`} />
              <Tooltip content={<CustomTooltip />} />
              <Line type="monotone" dataKey="Umsatz" stroke={PURPLE} strokeWidth={2} dot={false} activeDot={{ r: 4, fill: PURPLE, strokeWidth: 0 }} animationEasing="ease-out" animationDuration={800} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Bestellungen pro Tag">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={trendData} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="#EFEFEA" vertical={false} />
              <XAxis dataKey="date" tick={AXIS} tickLine={false} axisLine={false} interval={9} />
              <YAxis tick={AXIS} tickLine={false} axisLine={false} width={28} allowDecimals={false} />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(55,14,77,0.05)' }} />
              <Bar dataKey="Bestellungen" fill={PURPLE} animationEasing="ease-out" animationDuration={800} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* ── Brands + activity ── */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <SectionCard title="Top Marken"
          action={<span className="text-[13px] text-[#6B6B6B]">{hasMtdRevenue ? `Umsatz im ${currentMonthLabel}` : 'nach Produktanzahl'}</span>}>
          {rankedBrands.length === 0 ? (
            <p className="py-12 text-center text-[14px] text-[#6B6B6B]">Keine Marken vorhanden.</p>
          ) : (
            <ol className="divide-y divide-[#EFEFEA]">
              {rankedBrands.map(brand => {
                const val = hasMtdRevenue ? (mtdRevenueByBrand[brand.brandName] ?? 0) : (brand.productsCount ?? 0)
                return (
                  <li key={brand.id} className="px-4 sm:px-6 py-3.5">
                    <div className="flex items-center gap-3 text-[14px]">
                      <span className="flex-1 min-w-0 truncate font-medium text-[#0A0A0A]">{brand.brandName}</span>
                      <StatusBadge status={brand.status} />
                      <span className="w-24 text-right text-[#0A0A0A]">{hasMtdRevenue ? fmtEur(val) : val}</span>
                    </div>
                    <div className="mt-2.5 h-[3px] bg-[#EFEFEA]">
                      <div className="dash-bar h-full bg-[#370E4D]" style={{ width: `${Math.round((val / maxBrandVal) * 100)}%` }} />
                    </div>
                  </li>
                )
              })}
            </ol>
          )}
        </SectionCard>

        <SectionCard title="Letzte Aktivität">
          {activityEvents.length === 0 ? (
            <p className="py-12 text-center text-[14px] text-[#6B6B6B]">Keine Aktivität vorhanden.</p>
          ) : (
            <ul tabIndex={0} aria-label="Letzte Aktivität" className="divide-y divide-[#EFEFEA] max-h-[430px] overflow-y-auto">
              {activityEvents.map(event => (
                <li key={event.id} className="flex items-center gap-3 px-4 sm:px-6 py-3">
                  <span aria-hidden className="w-2 h-2 rounded-full shrink-0" style={{ background: event.dot }} />
                  <div className="flex-1 min-w-0">
                    <p className="text-[14px] text-[#0A0A0A]">{event.title}</p>
                    <p className="text-[13px] text-[#6B6B6B] truncate">{event.sub}</p>
                  </div>
                  <span className="text-[13px] text-[#6B6B6B] shrink-0">{relativeTime(event.at)}</span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      {/* ── Platform state ── */}
      <SectionCard title="Zustand der Plattform">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-12 gap-y-6 px-4 sm:px-6 py-6">
          <HealthBar label="Aktive Marken"          value={brandHealthPct}   sub={`${activeBrands} von ${brands.length}`} />
          <HealthBar label="Freigegebene Produkte"  value={productHealthPct} sub={`${approvedProducts} von ${products.length}`} />
          <HealthBar label="Gelieferte Bestellungen" value={orderFulfillPct} sub={`${deliveredOrders} von ${orders.length}, ${openOrders} noch offen`} />
          <HealthBar label="Bestellungen der letzten 30 Tage" value={activityPct} sub={`${orders30d} von ${orders.length}, ${activeCustomers || customers.length} aktive Kunden`} />
        </div>
      </SectionCard>

    </div>
  )
}
