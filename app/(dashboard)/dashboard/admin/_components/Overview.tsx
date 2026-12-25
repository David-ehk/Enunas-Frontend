'use client'

import { useMemo, useState } from 'react'
import { PageHeader, HealthBar, SectionCard, fmtEur, orderCount, StatusBadge } from './shared'
import type { AdminBrand, AdminCustomer, AdminApiProduct, ApiOrder } from '@/types/api'
import { ArrowRight, Search, X } from 'lucide-react'
import { isProductLive } from '@/lib/product'
import { awaitsApproval, isBrandApproved } from '@/lib/brandStatus'
import { berlinDate, berlinMonth } from '@/lib/business'
import { berlinDayOf, sumSales } from '@/lib/platformRevenue'
import PlatformFigures from './PlatformFigures'
import { NOT_AVAILABLE } from './loadable'
import { openReturns } from './openReturns'
import { useCountedSales, usePlatformFigures } from './usePlatformFigures'

const NO_ORDERS: ApiOrder[] = []
const NO_BRANDS: AdminBrand[] = []
const NO_PRODUCTS: AdminApiProduct[] = []
const NO_CUSTOMERS: AdminCustomer[] = []

/** Each list is null when it could not be loaded. */
interface Props {
  orders: ApiOrder[] | null
  /** Orders with an open return request, from the backend. Null when it could not be loaded. */
  returnRequests?: number | null
  brands: AdminBrand[] | null
  products: AdminApiProduct[] | null
  customers: AdminCustomer[] | null
  /** Number of open payment alerts, null when they could not be loaded. */
  alerts: number | null
  onNavigate: (tab: 'brands' | 'products' | 'returns' | 'alerts' | 'business') => void
}

// Presentational helpers — hoisted to module scope so they aren't recreated on every
// render of Overview (react-hooks/static-components).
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

function inLast(iso: string, days: number) { return new Date(iso) >= new Date(Date.now() - days * 86400000) }

function relativeTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime()
  const min = Math.floor(diff / 60000), hr = Math.floor(diff / 3600000), day = Math.floor(diff / 86400000)
  if (min < 1) return 'gerade'
  if (min < 60) return `${min} Min.`
  if (hr < 24) return `${hr} Std.`
  if (day < 7) return `${day}d`
  return new Date(iso).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })
}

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

export default function Overview({
  orders: loadedOrders, returnRequests = null, brands: loadedBrands, products: loadedProducts, customers: loadedCustomers, alerts, onNavigate,
}: Props) {
  const [searchQuery, setSearchQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)

  const { months, totals } = usePlatformFigures()
  const orders = loadedOrders ?? NO_ORDERS
  const brands = loadedBrands ?? NO_BRANDS
  const products = loadedProducts ?? NO_PRODUCTS
  const customers = loadedCustomers ?? NO_CUSTOMERS
  const notLoaded = [!loadedOrders && 'Bestellungen', !loadedBrands && 'Marken', !loadedProducts && 'Produkte'].filter(Boolean)
  const notSearched = [...notLoaded, !loadedCustomers && 'Kunden'].filter(Boolean)
  const { sales, note } = useCountedSales(loadedOrders, berlinDate())

  // ── KPI values ──
  const salesToday = sales?.filter(o => berlinDayOf(o.createdAt) === berlinDate())
  const openOrders   = orders.filter(o => ['PENDING', 'PROCESSING', 'PAID'].includes(o.status)).length
  const pendingBrands   = brands.filter(b => awaitsApproval(b.status)).length
  const pendingProducts = products.filter(p => p.status === 'PENDING').length
  const activeBrands    = brands.filter(b => isBrandApproved(b.status)).length
  const activeCustomers = customers.filter(c => c.status !== 'SUSPENDED' && c.status !== 'DEACTIVATED').length
  const approvedProducts = products.filter(p => isProductLive(p.status)).length
  const deliveredOrders  = orders.filter(o => o.status === 'DELIVERED').length
  const orders30d        = orders.filter(o => inLast(o.createdAt, 30)).length
  const brandHealthPct   = brands.length   > 0 ? Math.round(activeBrands / brands.length * 100) : 0
  const productHealthPct = products.length > 0 ? Math.round(approvedProducts / products.length * 100) : 0
  const orderFulfillPct  = orders.length   > 0 ? Math.round(deliveredOrders / orders.length * 100) : 0
  const activityPct      = Math.min(100, Math.round(orders30d / Math.max(orders.length, 1) * 100))

  // ── MTD revenue per brand ──
  const mtdRevenueByBrand = useMemo(() => {
    const month = months.kind === 'loaded' ? months.value.find(m => m.month === berlinMonth()) : undefined
    return Object.fromEntries((month?.brands ?? []).map(b => [b.brandName, Math.max(0, b.sales)]))
  }, [months])

  const tasks = [
    { id: 'brands' as const,   count: loadedBrands && pendingBrands,   label: 'Marken warten auf Freigabe' },
    { id: 'products' as const, count: loadedProducts && pendingProducts, label: 'Produkte warten auf Freigabe' },
    { id: 'returns' as const,  count: openReturns(loadedOrders, returnRequests), label: 'Rückgabeanfragen offen' },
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
        const isActive = isBrandApproved(b.status)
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
                {notSearched.length > 0 && (
                  <p className="mt-1 text-[13px] text-[#8B1E3F]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                    Nicht durchsucht, weil nicht geladen: {notSearched.join(', ')}.
                  </p>
                )}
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
            <span className="min-w-8 leading-none" style={{ fontFamily: 'var(--font-cormorant)', fontSize: typeof t.count === 'number' ? 32 : 18, fontWeight: 500, color: t.count ? '#370E4D' : '#767676' }}>{t.count ?? NOT_AVAILABLE}</span>
            <span className="flex-1 text-[14px] leading-snug text-[#0A0A0A]">{t.label}</span>
            <ArrowRight aria-hidden strokeWidth={1.5} className="w-4 h-4 text-[#6B6B6B] transition-transform duration-300 ease-out-expo group-hover:translate-x-1" />
          </button>
        ))}
      </section>

      {/* ── Revenue ── */}
      <PlatformFigures
        months={months}
        totals={totals}
        today={salesToday && { amount: fmtEur(sumSales(salesToday)), orders: orderCount(salesToday.length) }}
        note={note}
        onDetails={() => onNavigate('business')}
      />

      {/* ── Brands + activity ── */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <SectionCard title="Top Marken"
          action={<span className="text-[13px] text-[#6B6B6B]">{hasMtdRevenue ? `Umsatz im ${currentMonthLabel}` : 'nach Produktanzahl'}</span>}>
          {rankedBrands.length === 0 ? (
            <p className="py-12 text-center text-[14px] text-[#6B6B6B]">{loadedBrands ? 'Keine Marken vorhanden.' : 'Marken konnten nicht geladen werden.'}</p>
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

        <SectionCard title="Letzte Aktivität" note={notLoaded.length > 0 ? `Nicht geladen: ${notLoaded.join(', ')}.` : undefined}>
          {activityEvents.length === 0 ? (
            <p className="py-12 text-center text-[14px] text-[#6B6B6B]">{notLoaded.length > 0 ? NOT_AVAILABLE : 'Keine Aktivität vorhanden.'}</p>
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
          <HealthBar label="Aktive Marken"          value={loadedBrands && brandHealthPct} sub={loadedBrands ? `${activeBrands} von ${brands.length}` : NOT_AVAILABLE} />
          <HealthBar label="Freigegebene Produkte"  value={loadedProducts && productHealthPct} sub={loadedProducts ? `${approvedProducts} von ${products.length}` : NOT_AVAILABLE} />
          <HealthBar label="Gelieferte Bestellungen" value={loadedOrders && orderFulfillPct} sub={loadedOrders ? `${deliveredOrders} von ${orders.length}, ${openOrders} noch offen` : NOT_AVAILABLE} />
          <HealthBar label="Bestellungen der letzten 30 Tage" value={loadedOrders && activityPct} sub={`${loadedOrders ? `${orders30d} von ${orders.length}` : NOT_AVAILABLE}, ${loadedCustomers ? `${activeCustomers || customers.length} aktive Kunden` : `aktive Kunden ${NOT_AVAILABLE}`}`} />
        </div>
      </SectionCard>

    </div>
  )
}
