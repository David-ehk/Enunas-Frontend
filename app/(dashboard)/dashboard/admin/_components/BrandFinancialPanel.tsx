'use client'

import type { ReactNode } from 'react'
import type { AdminApiProduct, AdminBrand, AdminPayout, ApiOrder } from '@/types/api'
import { EmptyState, ItemCancellationBadge, SectionCard, StatusBadge, TH, TD, TableRow, fmt, fmtEur } from './shared'
import { X, TrendingUp, ShoppingBag, Package, Banknote } from 'lucide-react'
import { ADMIN_ORDERS_PAGE } from '@/lib/api/modules/adminApi'
import { grossProductAmount, ownItems, ownSkus, participatesIn } from '@/lib/brandRevenue'
import { isBrandApproved } from '@/lib/brandStatus'
import { describeOrderItem } from '@/lib/orderItemDisplay'
import type { ProductSales } from '@/lib/adminProductColumns'
import { ordersPageFull, totalsOfBrand, type BrandTotals } from '@/lib/platformRevenue'
import type { Loadable } from '@/lib/loadable'
import { amountText, loadableText, NOT_AVAILABLE } from './loadable'

function FinStat({
  icon, label, value, sub, accent,
}: {
  icon: ReactNode
  label: string
  value: string
  sub?: string
  accent?: boolean
}) {
  return (
    <div
      className={`rounded-xl border px-5 py-4 flex flex-col gap-1 transition-all duration-200 ${
        accent
          ? 'border-[#370E4D]/25 shadow-[0_2px_12px_rgba(55,14,77,0.14)]'
          : 'border-[#E8E8E8] bg-white shadow-[0_1px_4px_rgba(0,0,0,0.04)]'
      }`}
      style={accent ? { background: 'linear-gradient(135deg, #3D1055 0%, #370E4D 60%, #2E0A42 100%)' } : undefined}
    >
      <div className={`flex items-center gap-2 ${accent ? 'text-white/50' : 'text-[#6B6B6B]'}`}>
        <span className={`w-5 h-5 rounded-md inline-flex items-center justify-center ${accent ? 'bg-white/10' : 'bg-[#F5F5F0]'}`}>
          {icon}
        </span>
        <span className="text-[12px] uppercase tracking-[0.06em] font-medium" style={{ fontFamily: 'var(--font-league-spartan)' }}>
          {label}
        </span>
      </div>
      <p className={`text-[22px] font-semibold tracking-tight leading-none mt-1 ${accent ? 'text-white' : 'text-[#0A0A0A]'}`}>
        {value}
      </p>
      {sub && (
        <p className={`text-[12px] mt-0.5 ${accent ? 'text-white/45' : 'text-[#6B6B6B]'}`}>{sub}</p>
      )}
    </div>
  )
}

/* ── Brand Financial Slide-Over Panel ── */
export default function BrandFinancialPanel({
  brand,
  totals,
  products: loadedProducts,
  sales,
  orders,
  payouts,
  onClose,
}: {
  brand: AdminBrand
  /** Sales and paid orders per brand id, the same figures as in the list. */
  totals: Loadable<Map<string, BrandTotals>>
  /** null when they could not be loaded. */
  products: AdminApiProduct[] | null
  /** Null when they cannot be given exactly. */
  sales: ProductSales | null
  /** null when they could not be loaded, like `payouts`. */
  orders: ApiOrder[] | null
  payouts: AdminPayout[] | null
  onClose: () => void
}) {
  const products = loadedProducts ?? []
  const skus = ownSkus(products)
  const brandOrders = (orders ?? []).filter(o => ownItems(o, skus).length > 0 || participatesIn(o, brand.id))
  const ordersCapped = orders !== null && ordersPageFull(orders)
  const mayMissOrders = 'Ohne die Produkte lassen sich nicht alle Bestellungen zuordnen.'
  const noOrdersText = !orders ? 'Bestellungen konnten nicht geladen werden.'
    : !loadedProducts ? mayMissOrders
    : ordersCapped ? `Keine Bestellung unter den neuesten ${ADMIN_ORDERS_PAGE}.`
    : 'Noch keine Bestellungen.'
  const ordersNote = `Bestellungen in jedem Status. Warenwert vor Rabattcodes, Stornos und Erstattungen.${
    ordersCapped ? ` Nur die neuesten ${ADMIN_ORDERS_PAGE} Bestellungen des Shops sind berücksichtigt.` : ''}${
    !loadedProducts && brandOrders.length > 0 ? ` ${mayMissOrders}` : ''}`
  const productsNote = sales
    ? 'Verkauft und Umsatz: bezahlte Bestellungen ohne stornierte Artikel. Inkl. USt, ohne Versand, vor Rabattcodes und Erstattungen. Testbestellungen zählen mit.'
    : 'Verkauft und Umsatz sind nicht verfügbar, weil nicht alle Bestellungen geladen sind oder sich nicht alle verkauften Artikel zuordnen lassen.'

  const soldOf = (p: AdminApiProduct) => sales && (sales.get(String(p.id)) ?? { count: 0, revenue: 0 })
  const soldItems = sales && products.reduce((sum, p) => sum + (sales.get(String(p.id))?.count ?? 0), 0)

  const brandPayouts = (payouts ?? []).filter(p => String(p.brandPartnerId) === String(brand.id))
  const pendingPayoutTotal = brandPayouts
    .filter(p => p.status === 'PENDING' || p.status === 'APPROVED')
    .reduce((sum, p) => sum + p.amount, 0)

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px] transition-opacity duration-300"
        onClick={onClose}
      />

      {/* Slide-over panel */}
      <div className="fixed inset-y-0 right-0 z-50 w-full max-w-[760px] flex flex-col bg-[#F8F8F5] shadow-[−8px_0_40px_rgba(0,0,0,0.12)] overflow-hidden">

        {/* ── Panel Header ── */}
        <div className="flex items-start justify-between px-8 pt-7 pb-6 bg-white border-b border-[#EBEBEB]">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-3">
              <h2 className="text-[20px] font-semibold text-[#0A0A0A] tracking-tight"
                style={{ fontFamily: 'var(--font-league-spartan)' }}>
                {brand.brandName}
              </h2>
              <StatusBadge status={isBrandApproved(brand.status) ? 'APPROVED' : brand.status} />
            </div>
            <p className="text-[13px] text-[#6B6B6B]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
              {brand.email ?? brand.userEmail ?? brand.contactEmail ?? '—'}
            </p>
            <p className="text-[12px] uppercase tracking-[0.1em] text-[#767676] font-mono">
              ID: {brand.id}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-[#6B6B6B] hover:text-[#0A0A0A] hover:bg-[#F0F0EB] transition-all duration-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ── Scrollable body ── */}
        <div className="flex-1 overflow-y-auto px-8 py-7 space-y-8">

          {/* ── KPI Cards ── */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <FinStat
              icon={<TrendingUp className="w-3 h-3" />}
              label="Gesamtumsatz"
              value={amountText(totals, t => totalsOfBrand(t, brand.id).sales)}
              sub="Inkl. USt und Versand, nach Erstattungen"
              accent
            />
            <FinStat
              icon={<ShoppingBag className="w-3 h-3" />}
              label="Verkaufte Artikel"
              value={soldItems === null ? NOT_AVAILABLE : String(soldItems)}
              sub={loadedProducts ? `${products.length} Produkt${products.length !== 1 ? 'e' : ''} im Katalog` : undefined}
            />
            <FinStat
              icon={<Package className="w-3 h-3" />}
              label="Bestellungen"
              value={loadableText(totals, t => totalsOfBrand(t, brand.id).orders, String)}
              sub="Bezahlt, auch später stornierte"
            />
            <FinStat
              icon={<Banknote className="w-3 h-3" />}
              label="Ausstehend"
              value={payouts ? fmtEur(pendingPayoutTotal) : NOT_AVAILABLE}
              sub={payouts ? `${brandPayouts.length} Auszahlung${brandPayouts.length !== 1 ? 'en' : ''} gesamt` : undefined}
            />
          </div>

          {/* ── Produkte ── */}
          <SectionCard title="Produkte" count={loadedProducts?.length} note={productsNote}>
            {products.length === 0 ? <EmptyState message={loadedProducts ? 'Keine Produkte vorhanden.' : 'Produkte konnten nicht geladen werden.'} /> : (
              <table className="w-full">
                <thead>
                  <tr>
                    <TH>Produkt</TH>
                    <TH>Status</TH>
                    <TH>Verkauft</TH>
                    <TH>Umsatz</TH>
                  </tr>
                </thead>
                <tbody>
                  {products.map(p => {
                    const sold = soldOf(p)
                    return (
                      <TableRow key={p.id}>
                        <TD>
                          <div className="flex flex-col gap-0.5">
                            <span className="font-medium text-[#0A0A0A] text-[13px]">{p.name}</span>
                            <span className="text-[12px] text-[#767676] font-mono">{p.sku}</span>
                          </div>
                        </TD>
                        <TD><StatusBadge status={p.status} /></TD>
                        <TD>{sold ? sold.count : NOT_AVAILABLE}</TD>
                        <TD className="font-medium text-[#0A0A0A]">{sold ? fmtEur(sold.revenue) : NOT_AVAILABLE}</TD>
                      </TableRow>
                    )
                  })}
                </tbody>
              </table>
            )}
          </SectionCard>

          {/* ── Bestellverlauf ── */}
          <SectionCard title="Bestellverlauf" count={orders && loadedProducts ? brandOrders.length : undefined} note={ordersNote}>
            {brandOrders.length === 0 ? <EmptyState message={noOrdersText} /> : (
              <table className="w-full">
                <thead>
                  <tr>
                    <TH>Bestell-ID</TH>
                    <TH>Datum</TH>
                    <TH>Status</TH>
                    <TH>Artikel dieser Marke</TH>
                    <TH>Warenwert (Marke)</TH>
                  </tr>
                </thead>
                <tbody>
                  {brandOrders.slice().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).map(order => {
                    const relevantItems = ownItems(order, skus)
                    const itemCount = relevantItems.reduce((sum, i) => sum + i.quantity, 0)
                    return (
                      <TableRow key={order.id}>
                        <TD>
                          <span className="font-mono text-[12px] text-[#6B6B6B]">
                            {order.orderNumber ?? `#${String(order.id).slice(-8).toUpperCase()}`}
                          </span>
                        </TD>
                        <TD className="text-[#6B6B6B]">{fmt(order.createdAt)}</TD>
                        <TD><StatusBadge status={order.status} /></TD>
                        <TD>
                          <div className="flex flex-col gap-0.5">
                            {relevantItems.map((item, idx) => (
                              <span key={idx} className="text-[12px] text-[#2D2D2D]">
                                {describeOrderItem(item).label} ×{item.quantity}
                                {item.variantSize && <span className="text-[#6B6B6B]"> · {item.variantSize}</span>}
                                {' '}<ItemCancellationBadge item={item} />
                              </span>
                            ))}
                            <span className="text-[12px] text-[#767676]">{itemCount > 0 ? `${itemCount} Artikel` : NOT_AVAILABLE}</span>
                          </div>
                        </TD>
                        <TD className="font-medium text-[#0A0A0A]">{itemCount > 0 ? fmtEur(grossProductAmount(order, skus)) : NOT_AVAILABLE}</TD>
                      </TableRow>
                    )
                  })}
                </tbody>
              </table>
            )}
          </SectionCard>

          {/* ── Auszahlungen ── */}
          <SectionCard title="Auszahlungen" count={payouts ? brandPayouts.length : undefined}>
            {brandPayouts.length === 0 ? <EmptyState message={payouts ? 'Keine Auszahlungen vorhanden.' : 'Auszahlungen konnten nicht geladen werden.'} /> : (
              <table className="w-full">
                <thead>
                  <tr>
                    <TH>ID</TH>
                    <TH>Datum</TH>
                    <TH>Status</TH>
                    <TH>Betrag</TH>
                    <TH>Bezahlt am</TH>
                  </tr>
                </thead>
                <tbody>
                  {brandPayouts.slice().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).map(payout => (
                    <TableRow key={payout.id}>
                      <TD>
                        <span className="font-mono text-[12px] text-[#6B6B6B]">
                          #{String(payout.id).slice(-8).toUpperCase()}
                        </span>
                      </TD>
                      <TD className="text-[#6B6B6B]">{fmt(payout.createdAt)}</TD>
                      <TD><StatusBadge status={payout.status} /></TD>
                      <TD className="font-semibold text-[#0A0A0A]">{fmtEur(payout.amount)}</TD>
                      <TD className="text-[#6B6B6B]">{payout.paidAt ? fmt(payout.paidAt) : '—'}</TD>
                    </TableRow>
                  ))}
                </tbody>
              </table>
            )}
          </SectionCard>

          {/* ── Bankverbindung ── */}
          {(brand.iban || brand.bankAccountHolder) && (
            <div className="bg-white rounded-xl border border-[#E8E8E8] px-6 py-5 shadow-[0_1px_4px_rgba(0,0,0,0.04)]">
              <h3 className="text-[13px] font-semibold text-[#0A0A0A] mb-4"
                style={{ fontFamily: 'var(--font-league-spartan)', letterSpacing: '0.03em' }}>
                Bankverbindung
              </h3>
              <div className="grid grid-cols-2 gap-4">
                {[
                  { label: 'IBAN',         value: brand.iban },
                  { label: 'Kontoinhaber', value: brand.bankAccountHolder },
                ].map(({ label, value }) => value ? (
                  <div key={label}>
                    <p className="text-[12px] uppercase tracking-[0.10em] text-[#6B6B6B] font-medium mb-1"
                      style={{ fontFamily: 'var(--font-league-spartan)' }}>
                      {label}
                    </p>
                    <p className="font-mono text-[13px] text-[#0A0A0A]">{value}</p>
                  </div>
                ) : null)}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  )
}
