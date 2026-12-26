'use client'

import { awaitsApproval, isBrandApproved } from '@/lib/brandStatus'
import React, { useState, useEffect, useMemo } from 'react'
import { adminApi, FetchError } from '@/lib/api'
import type { AdminBrand, AdminApiProduct, ApiOrder, AdminPayout } from '@/types/api'
import { PageHeader, KPIGrid, KPICell, SectionCard, StatusBadge, ActionDialog, EmptyState, Loader, FilterBar, SearchInput, TH, TD, TableRow, fmt, fmtEur, dailyCounts, dailySumByKey, weekDeltaStr } from './shared'
import { ChevronDown, ChevronUp, X } from 'lucide-react'
import BrandFinancialPanel from './BrandFinancialPanel'
import BrandShippingProfile, { type ShippingPatch } from './BrandShippingProfile'
import { FLabel, FInput } from './brandFormFields'
import BrandStammdatenEditor from './BrandStammdatenEditor'
import BrandIdentityRows from './BrandIdentityRows'
import { brandProductSales } from '@/lib/adminProductColumns'
import { totalsOfBrand } from '@/lib/platformRevenue'
import { amountText, NOT_AVAILABLE } from './loadable'
import { useBrandTotals } from './usePlatformFigures'
import BrandVatCheck, { type VatPatch } from './BrandVatCheck'

type Filter = 'all' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED'

// Mirrors backend SetPayoutProfileDto exactly — { iban, bankAccountHolder }
interface PayoutDraft {
  iban: string
  bankAccountHolder: string
}

// Address fields are @NotBlank in the backend; `domestic` is derived server-side
// from addressCountry === 'DE' and cannot be set independently.
function isDomesticDerived(brand: { domestic?: boolean; isDomestic?: boolean; addressCountry?: string }): boolean {
  return brand.domestic ?? brand.isDomestic ?? brand.addressCountry === 'DE'
}

function ActionBtn({
  onClick, disabled, variant, children,
}: {
  onClick: () => void
  disabled?: boolean
  variant: 'danger' | 'success' | 'warning' | 'ghost' | 'purple'
  children: React.ReactNode
}) {
  const styles = {
    danger:  'border-[#8B1E3F]/25 text-[#8B1E3F] hover:bg-[#8B1E3F] hover:text-white hover:border-[#8B1E3F]',
    success: 'border-[#1A5A3C]/25 text-[#1A5A3C] hover:bg-[#1A5A3C] hover:text-white hover:border-[#1A5A3C]',
    warning: 'border-[#7A5C1E]/25 text-[#7A5C1E] hover:bg-[#7A5C1E] hover:text-white hover:border-[#7A5C1E]',
    ghost:   'border-[#E8E8E8] text-[#6B6B6B] hover:bg-[#F5F5F0] hover:text-[#2D2D2D]',
    purple:  'border-[#370E4D]/20 text-[#370E4D] hover:bg-[#370E4D] hover:text-white hover:border-[#370E4D]',
  }
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[12px] font-medium border transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed ${styles[variant]}`}
      style={{ fontFamily: 'var(--font-league-spartan)' }}
    >
      {children}
    </button>
  )
}

/* ═══════════════════════════════════════════════════════════════
   Main Brands component
═══════════════════════════════════════════════════════════════ */
/** `orders` is null when they could not be loaded. */
export default function Brands({ orders }: { orders: ApiOrder[] | null }) {
  // null when they could not be loaded, like the payouts.
  const [brands, setBrands]     = useState<AdminBrand[] | null>(null)
  const [products, setProducts] = useState<AdminApiProduct[] | null>(null)
  const [loading, setLoading]   = useState(true)
  const [filter, setFilter]     = useState<Filter>('all')
  const [search, setSearch]     = useState('')
  const [expanded, setExpanded] = useState<string | null>(null)
  const [acting, setActing]     = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [confirmSuspend, setConfirmSuspend] = useState<AdminBrand | null>(null)
  const [confirmReject, setConfirmReject] = useState<AdminBrand | null>(null)
  const [editingPayout, setEditingPayout] = useState<string | null>(null)
  const [payoutDraft, setPayoutDraft] = useState<PayoutDraft>({ iban: '', bankAccountHolder: '' })
  const [savingPayout, setSavingPayout] = useState(false)
  const [payoutError, setPayoutError]   = useState<string | null>(null)
  const [payouts, setPayouts]           = useState<AdminPayout[] | null>(null)

  // Shipping profile editing

  // Stammdaten editing
  const [editingStamm, setEditingStamm] = useState<string | null>(null)

  // §22f export
  const [export22fId, setExport22fId]     = useState<string | null>(null)
  const [exportPeriod, setExportPeriod]   = useState(() => {
    const d = new Date(); d.setMonth(d.getMonth() - 1)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })
  const [exportFormat, setExportFormat]   = useState<'csv' | 'json'>('csv')
  const [exporting, setExporting]         = useState(false)

  // Financial panel
  const [selectedBrand, setSelectedBrand] = useState<AdminBrand | null>(null)
  const productSales = selectedBrand && orders && products && brandProductSales(orders, products, selectedBrand.id)
  const brandTotals = useBrandTotals()

  useEffect(() => {
    Promise.all([
      adminApi.brands.getAll().catch(() => null),
      adminApi.products.getAll().catch(() => null),
      adminApi.payouts.getAll().catch(() => null),
    ]).then(([b, p, py]) => { setBrands(b); setProducts(p); setPayouts(py) }).finally(() => setLoading(false))
  }, [])

  const missing = loading ? '…' : NOT_AVAILABLE
  const productsByBrand = (brandName: string) => products && products.filter(p => p.brandName === brandName)
  const patchBrand = (id: string, patch: Partial<AdminBrand>) =>
    setBrands(prev => prev && prev.map(b => b.id === id ? { ...b, ...patch } : b))

  const kpiData = useMemo(() => {
    const now = new Date()
    const y = now.getFullYear(), m = now.getMonth()
    const prevY = m === 0 ? y - 1 : y
    const prevM = m === 0 ? 11 : m - 1
    const inMonth = (s?: string, ty = y, tm = m) => {
      if (!s) return false
      const d = new Date(s); return d.getFullYear() === ty && d.getMonth() === tm
    }

    const list      = brands ?? []
    const active    = list.filter(b => isBrandApproved(b.status))
    const activeCount = active.length
    const avgProducts = !brands || !products ? null : activeCount > 0 ? (products.length / activeCount).toFixed(1) : '0'

    const released    = (payouts ?? []).filter(p => p.status === 'PAID' || p.status === 'APPROVED')
    const mtdPayouts  = released.filter(p => inMonth(p.createdAt))
    const prevPayouts = released.filter(p => inMonth(p.createdAt, prevY, prevM))
    const payoutsMTD  = mtdPayouts.reduce((s, p) => s + p.amount, 0)
    const payoutsPrev = prevPayouts.reduce((s, p) => s + p.amount, 0)

    const newMTD  = list.filter(b => inMonth(b.createdAt)).length
    const newPrev = list.filter(b => inMonth(b.createdAt, prevY, prevM)).length

    return {
      activeCount,
      avgProducts,
      payoutsMTD,
      payoutsDelta:   weekDeltaStr(payoutsMTD, payoutsPrev),
      payoutSpark:    dailySumByKey(released, 'amount'),
      pending:        list.filter(b => awaitsApproval(b.status)).length,
      newMTD,
      newBrandsDelta: weekDeltaStr(newMTD, newPrev),
      brandSpark:     dailyCounts(list.filter(b => !!b.createdAt) as { createdAt: string }[]),
    }
  }, [brands, products, payouts])
  const payoutsKpi = payouts
    ? { value: fmtEur(kpiData.payoutsMTD), delta: kpiData.payoutsDelta, spark: kpiData.payoutSpark }
    : { value: missing }
  const activeKpi = brands
    ? { value: kpiData.activeCount, delta: kpiData.newBrandsDelta, spark: kpiData.brandSpark }
    : { value: missing }

  const visible = (brands ?? []).filter(b => {
    const q = search.toLowerCase()
    const matchSearch = !q || b.brandName.toLowerCase().includes(q) || (b.email ?? b.userEmail ?? b.contactEmail ?? '').toLowerCase().includes(q)
    if (!matchSearch) return false
    if (filter === 'APPROVED') return isBrandApproved(b.status)
    if (filter === 'PENDING') return awaitsApproval(b.status)
    if (filter !== 'all') return b.status === filter
    return true
  })

  /** Whether it worked. If not, the reason is in actionError. */
  async function act(id: string, action: 'approve' | 'reject' | 'suspend'): Promise<boolean> {
    setActing(id)
    setActionError(null)
    try {
      await adminApi.brands[action](id)
      const nextStatus = action === 'approve' ? 'APPROVED' : action === 'reject' ? 'REJECTED' : 'SUSPENDED'
      patchBrand(id, { status: nextStatus as AdminBrand['status'] })
      return true
    } catch (err) {
      const label = action === 'approve' ? 'Genehmigen' : action === 'reject' ? 'Ablehnen' : 'Sperren'
      const reason = err instanceof FetchError
        ? `${err.message} (${err.status})`
        : 'Unbekannter Fehler — bitte erneut versuchen.'
      setActionError(`${label} fehlgeschlagen: ${reason}`)
      return false
    } finally { setActing(null) }
  }

  async function savePayoutProfile(brandId: string) {
    const iban = payoutDraft.iban.replace(/\s+/g, '').toUpperCase()
    if (!iban || !payoutDraft.bankAccountHolder.trim()) {
      setPayoutError('IBAN und Kontoinhaber sind Pflichtfelder.')
      return
    }
    setSavingPayout(true)
    setPayoutError(null)
    try {
      await adminApi.brands.setPayoutProfile(brandId, {
        iban,
        bankAccountHolder: payoutDraft.bankAccountHolder.trim(),
      })
      // BrandPartnerResponseDto doesn't echo bank data — keep it locally for display
      patchBrand(brandId, { iban, bankAccountHolder: payoutDraft.bankAccountHolder.trim() })
      setEditingPayout(null)
    } catch {
      setPayoutError('Speichern fehlgeschlagen — bitte IBAN-Format prüfen und erneut versuchen.')
    } finally { setSavingPayout(false) }
  }

  function applyShippingPatch(brandId: string, patch: ShippingPatch) {
    patchBrand(brandId, patch)
  }

  function applyVatPatch(brandId: string, patch: VatPatch) {
    patchBrand(brandId, patch)
    setSelectedBrand(prev => prev && prev.id === brandId ? { ...prev, ...patch } : prev)
  }

  async function download22f(brandId: string) {
    setExporting(true)
    try {
      const blob = await adminApi.brands.export22f(brandId, exportPeriod, exportFormat)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `22f-export_${brandId}_${exportPeriod}.${exportFormat}`
      a.click()
      URL.revokeObjectURL(url)
    } catch { /* silent */ } finally { setExporting(false) }
  }

  const counted = (label: string, matches: (status: string) => boolean) =>
    brands ? `${label} (${brands.filter(b => matches(b.status)).length})` : label
  const FILTERS: { id: Filter; label: string }[] = [
    { id: 'all',       label: 'Alle' },
    { id: 'PENDING',   label: counted('Ausstehend', awaitsApproval) },
    { id: 'APPROVED',  label: counted('Genehmigt', isBrandApproved) },
    { id: 'REJECTED',  label: counted('Abgelehnt', s => s === 'REJECTED') },
    { id: 'SUSPENDED', label: counted('Gesperrt', s => s === 'SUSPENDED') },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
       
        joined title="Marken"
        italicTitle="verwaltung."
      />

      <KPIGrid>
        <KPICell accent
          label="Ausstehend"
          value={brands ? kpiData.pending : missing}
          sub="Benötigen Genehmigung"
        />
        <KPICell
          label="Aktive Marken"
          {...activeKpi}
          sub="Genehmigt"
          period="MTD"
        />
        <KPICell
          label="Ø Produkte / Marke"
          value={kpiData.avgProducts ?? missing}
          sub={products ? `${products.length} Produkte gesamt` : undefined}
        />
        <KPICell
          label="Payouts MTD"
          {...payoutsKpi}
          sub="Genehmigt + bezahlt"
          period="vs. Vormonat"
        />
      </KPIGrid>

      <div className="flex items-center gap-3 flex-wrap">
        <FilterBar options={FILTERS} value={filter} onChange={v => setFilter(v as Filter)} />
        <div className="flex-1 min-w-[200px] max-w-xs">
          <SearchInput value={search} onChange={setSearch} placeholder="Marke oder E-Mail suchen…" />
        </div>
      </div>

      {actionError && (
        <div className="flex items-start gap-2 rounded-lg border border-[#8B1E3F]/25 bg-[#8B1E3F]/6 px-4 py-3"
          style={{ fontFamily: 'var(--font-league-spartan)' }}>
          <p className="flex-1 text-[13px] text-[#8B1E3F] m-0">{actionError}</p>
          <button onClick={() => setActionError(null)} className="text-[#8B1E3F] hover:text-[#8B1E3F] transition-colors">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <SectionCard
        title="Marken"
        count={brands ? visible.length : undefined}
        note="Umsatz: was Kunden bezahlt haben, inkl. USt und Versand, nach Erstattungen. Das ist nicht die Provision von Enunas. Ausgeschlossene Testbestellungen zählen nicht mit."
      >
        {loading ? <Loader /> : visible.length === 0 ? <EmptyState message={brands ? 'Keine Marken gefunden.' : 'Marken konnten nicht geladen werden.'} /> : (
          <table className="w-full">
            <thead>
              <tr>
                <TH>Marke</TH>
                <TH>E-Mail</TH>
                <TH>Status</TH>
                <TH>Produkte</TH>
                <TH>Umsatz</TH>
                <TH>Registriert</TH>
                <TH>Aktionen</TH>
              </tr>
            </thead>
            <tbody>
              {visible.map(brand => {
                const brandProducts = productsByBrand(brand.brandName)
                return (
                  <React.Fragment key={brand.id}>
                    <TableRow>
                      <TD>
                        <button
                          onClick={() => setSelectedBrand(brand)}
                          className="font-medium text-[#0A0A0A] hover:text-[#370E4D] hover:underline underline-offset-2 transition-colors duration-150 text-left"
                          style={{ fontFamily: 'var(--font-league-spartan)' }}
                        >
                          {brand.brandName}
                        </button>
                      </TD>
                      <TD className="text-[#6B6B6B]">{brand.email ?? brand.userEmail ?? brand.contactEmail ?? '—'}</TD>
                      <TD><StatusBadge status={isBrandApproved(brand.status) ? 'APPROVED' : brand.status} /></TD>
                      <TD className="text-[#6B6B6B]">{brandProducts ? brandProducts.length : NOT_AVAILABLE}</TD>
                      <TD className="font-medium text-[#0A0A0A]">{amountText(brandTotals, totals => totalsOfBrand(totals, brand.id).sales)}</TD>
                      <TD className="text-[#6B6B6B]">{brand.createdAt ? fmt(brand.createdAt) : '—'}</TD>
                      <TD>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {/* Finanzen button */}
                          <ActionBtn variant="purple" onClick={() => setSelectedBrand(brand)}>
                            Finanzen
                          </ActionBtn>
                          <ActionBtn variant="ghost" onClick={() => {
                            setExpanded(brand.id)
                            setExport22fId(export22fId === brand.id ? null : brand.id)
                          }}>
                            §22f-Export
                          </ActionBtn>

                          <button
                            onClick={() => setExpanded(expanded === brand.id ? null : brand.id)}
                            className="p-1.5 rounded-lg hover:bg-[#F5F5F0] text-[#6B6B6B] hover:text-[#6B6B6B] transition-all duration-200"
                          >
                            {expanded === brand.id
                              ? <ChevronUp className="w-3.5 h-3.5" />
                              : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                          {(awaitsApproval(brand.status) || brand.status === 'REJECTED') && (
                            <ActionBtn variant="success" disabled={acting === brand.id} onClick={() => act(brand.id, 'approve')}>
                              Genehmigen
                            </ActionBtn>
                          )}
                          {awaitsApproval(brand.status) && (
                            <ActionBtn variant="danger" disabled={acting === brand.id} onClick={() => { setActionError(null); setConfirmReject(brand) }}>
                              Ablehnen
                            </ActionBtn>
                          )}
                          {isBrandApproved(brand.status) && (
                            <ActionBtn variant="warning" disabled={acting === brand.id} onClick={() => { setActionError(null); setConfirmSuspend(brand) }}>
                              Sperren
                            </ActionBtn>
                          )}
                          {brand.status === 'SUSPENDED' && (
                            <ActionBtn variant="success" disabled={acting === brand.id} onClick={() => act(brand.id, 'approve')}>
                              Entsperren
                            </ActionBtn>
                          )}
                        </div>
                      </TD>
                    </TableRow>

                    {expanded === brand.id && (
                      <tr className="border-b border-[#F0F0EB]" style={{ background: '#F8F8F5' }}>
                        <td colSpan={7} className="px-6 py-5">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-4">
                            <div>
                              <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] font-medium mb-1.5">Brand-ID</p>
                              <p className="font-mono text-[12px] text-[#2D2D2D]">{brand.id}</p>
                            </div>
                            <div>
                              <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] font-medium mb-1.5">Status</p>
                              <StatusBadge status={isBrandApproved(brand.status) ? 'APPROVED' : brand.status} />
                            </div>
                            <div>
                              <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] font-medium mb-1.5">Produkte</p>
                              <p className="text-[13px] text-[#0A0A0A]">{brandProducts ? `${brandProducts.length} Produkte` : NOT_AVAILABLE}</p>
                            </div>
                          </div>

                          {/* Produktliste */}
                          <div className="pt-3 border-t border-[#EBEBEB]">
                            <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] font-medium mb-2">Produktliste</p>
                            {!brandProducts ? (
                              <p className="text-[12px] text-[#6B6B6B]">Produkte konnten nicht geladen werden.</p>
                            ) : brandProducts.length === 0 ? (
                              <p className="text-[12px] text-[#6B6B6B]">Keine Produkte</p>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                {brandProducts.slice(0, 10).map(p => (
                                  <span key={p.id} className="inline-flex items-center gap-1.5 text-[12px] bg-white border border-[#E8E8E8] px-2.5 py-1 rounded-lg">
                                    {p.name} <StatusBadge status={p.status} />
                                  </span>
                                ))}
                                {brandProducts.length > 10 && (
                                  <span className="text-[12px] text-[#6B6B6B] px-2 py-1">+{brandProducts.length - 10} mehr</span>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Stammdaten (§22f) */}
                          <div className="pt-4 mt-4 border-t border-[#EBEBEB]">
                            <div className="flex items-center justify-between mb-3">
                              <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] font-medium"
                                style={{ fontFamily: 'var(--font-league-spartan)' }}>
                                Stammdaten (§22f)
                              </p>
                              {editingStamm !== brand.id && (
                                <button
                                  onClick={() => setEditingStamm(brand.id)}
                                  className="text-[12px] font-medium hover:underline transition-all duration-200"
                                  style={{ color: '#370E4D', fontFamily: 'var(--font-league-spartan)' }}
                                >
                                  Bearbeiten
                                </button>
                              )}
                            </div>

                            {editingStamm === brand.id ? (
                              <BrandStammdatenEditor brand={brand} onSaved={updated => { patchBrand(brand.id, updated); setEditingStamm(null) }} onClose={() => setEditingStamm(null)} />
                            ) : brand.legalName ? (
                              <div className="grid grid-cols-2 gap-3">
                                <div>
                                  <p className="text-[12px] uppercase tracking-[0.10em] text-[#6B6B6B] font-medium mb-1"
                                    style={{ fontFamily: 'var(--font-league-spartan)' }}>Firmenbezeichnung</p>
                                  <p className="text-[13px] text-[#0A0A0A]">{brand.legalName}</p>
                                </div>
                                <div>
                                  <p className="text-[12px] uppercase tracking-[0.10em] text-[#6B6B6B] font-medium mb-1"
                                    style={{ fontFamily: 'var(--font-league-spartan)' }}>Typ</p>
                                  <span
                                    className={`inline-block px-2 py-0.5 text-[12px] uppercase tracking-[0.1em] font-medium ${isDomesticDerived(brand) ? 'text-[#1A5A3C]' : 'text-[#370E4D]'}`}
                                    style={{ fontFamily: 'var(--font-league-spartan)', background: isDomesticDerived(brand) ? 'rgba(26,90,60,0.08)' : 'rgba(55,14,77,0.08)' }}
                                  >
                                    {isDomesticDerived(brand) ? 'Inland · 19 % USt' : brand.euBrand === false ? 'Drittland' : 'EU · Reverse Charge'}
                                  </span>
                                </div>
                                {(brand.addressStreet || brand.addressCity) && (
                                  <div className="col-span-2">
                                    <p className="text-[12px] uppercase tracking-[0.10em] text-[#6B6B6B] font-medium mb-1"
                                      style={{ fontFamily: 'var(--font-league-spartan)' }}>Anschrift</p>
                                    <p className="text-[13px] text-[#0A0A0A]">
                                      {[brand.addressStreet, `${brand.addressPostalCode ?? ''} ${brand.addressCity ?? ''}`.trim(), brand.addressCountry].filter(Boolean).join(', ')}
                                    </p>
                                  </div>
                                )}
                                <BrandIdentityRows rows={[{ label: 'USt-IdNr.', value: brand.vatId, mono: true }]} />
                                <BrandVatCheck brand={brand} onUpdated={applyVatPatch} />
                                <BrandIdentityRows rows={[
                                  { label: 'Steuernummer', value: brand.taxNumber, mono: true },
                                  { label: 'Verkäufertyp', value: brand.sellerType ? (brand.sellerType === 'ENTITY' ? 'Unternehmen' : 'Privatperson') : null },
                                  { label: 'Geburtsdatum', value: brand.dateOfBirth, mono: true },
                                  { label: 'Steuerliche Identifikationsnummer', value: brand.taxIdentificationNumber, mono: true },
                                  { label: 'Handelsregisternummer', value: brand.businessRegistrationNumber, mono: true },
                                ]} />
                                {brand.updatedAt && (
                                  <div className="col-span-2">
                                    <p className="text-[12px] text-[#767676]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                                      Zuletzt geändert: {fmt(brand.updatedAt)}
                                    </p>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <p className="text-[12px] text-[#6B6B6B] italic">Keine Stammdaten hinterlegt — klicken Sie auf Bearbeiten, um sie einzutragen.</p>
                            )}
                          </div>

                          {/* §22f-Export */}
                          {export22fId === brand.id && (
                            <div className="pt-4 mt-4 border-t border-[#EBEBEB]">
                              <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] font-medium mb-3"
                                style={{ fontFamily: 'var(--font-league-spartan)' }}>
                                §22f-Datenexport
                              </p>
                              <div className="flex items-end gap-3 flex-wrap">
                                <div>
                                  <FLabel>Abrechnungsmonat</FLabel>
                                  <input
                                    type="month"
                                    value={exportPeriod}
                                    onChange={e => setExportPeriod(e.target.value)}
                                    className="text-[13px] border border-[#E8E8E8] bg-white rounded-lg px-3 py-2 focus:outline-none focus:border-[#370E4D]/40 focus:ring-2 focus:ring-[#370E4D]/8 transition-all duration-200"
                                    style={{ fontFamily: 'var(--font-league-spartan)' }}
                                  />
                                </div>
                                <div>
                                  <FLabel>Format</FLabel>
                                  <select
                                    value={exportFormat}
                                    onChange={e => setExportFormat(e.target.value as 'csv' | 'json')}
                                    className="text-[13px] border border-[#E8E8E8] bg-white rounded-lg px-3 py-2 focus:outline-none focus:border-[#370E4D]/40 focus:ring-2 focus:ring-[#370E4D]/8 transition-all duration-200"
                                    style={{ fontFamily: 'var(--font-league-spartan)' }}
                                  >
                                    <option value="csv">CSV</option>
                                    <option value="json">JSON</option>
                                  </select>
                                </div>
                                <button
                                  onClick={() => download22f(brand.id)}
                                  disabled={exporting || !exportPeriod}
                                  className="h-8 px-4 rounded-lg text-[12px] font-medium text-white transition-all duration-200 disabled:opacity-40"
                                  style={{ fontFamily: 'var(--font-league-spartan)', background: '#370E4D' }}
                                >
                                  {exporting ? 'Lädt…' : 'Herunterladen'}
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Auszahlungsprofil */}
                          <div className="pt-4 mt-4 border-t border-[#EBEBEB]">
                            <div className="flex items-center justify-between mb-3">
                              <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] font-medium">Auszahlungsprofil</p>
                              {editingPayout !== brand.id && (
                                <button
                                  onClick={() => {
                                    setEditingPayout(brand.id)
                                    setPayoutError(null)
                                    setPayoutDraft({
                                      iban: brand.iban ?? '',
                                      bankAccountHolder: brand.bankAccountHolder ?? '',
                                    })
                                  }}
                                  className="text-[12px] font-medium hover:underline transition-all duration-200"
                                  style={{ color: '#370E4D', fontFamily: 'var(--font-league-spartan)' }}
                                >
                                  Bearbeiten
                                </button>
                              )}
                            </div>

                            {editingPayout === brand.id ? (
                              <div className="space-y-3">
                                <div className="grid grid-cols-2 gap-3">
                                  <div>
                                    <FLabel>IBAN</FLabel>
                                    <FInput
                                      value={payoutDraft.iban}
                                      onChange={v => setPayoutDraft(d => ({ ...d, iban: v }))}
                                      placeholder="DE00 0000 0000 0000 0000 00"
                                    />
                                  </div>
                                  <div>
                                    <FLabel>Kontoinhaber</FLabel>
                                    <FInput
                                      value={payoutDraft.bankAccountHolder}
                                      onChange={v => setPayoutDraft(d => ({ ...d, bankAccountHolder: v }))}
                                    />
                                  </div>
                                </div>
                                {payoutError && (
                                  <p className="text-[12px] font-medium" style={{ fontFamily: 'var(--font-league-spartan)', color: '#8B1E3F' }}>
                                    {payoutError}
                                  </p>
                                )}
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    onClick={() => { setEditingPayout(null); setPayoutError(null) }}
                                    className="h-7 px-3.5 rounded-lg text-[12px] font-medium text-[#6B6B6B] border border-[#E8E8E8] hover:bg-[#F5F5F0] transition-all duration-200"
                                    style={{ fontFamily: 'var(--font-league-spartan)' }}
                                  >
                                    Abbrechen
                                  </button>
                                  <button
                                    onClick={() => savePayoutProfile(brand.id)}
                                    disabled={savingPayout}
                                    className="h-7 px-3.5 rounded-lg text-[12px] font-medium text-white transition-all duration-200 disabled:opacity-40"
                                    style={{ fontFamily: 'var(--font-league-spartan)', background: '#370E4D' }}
                                  >
                                    {savingPayout ? 'Speichert…' : 'Speichern'}
                                  </button>
                                </div>
                              </div>
                            ) : brand.iban ? (
                              <div className="grid grid-cols-2 gap-3">
                                <div>
                                  <p className="text-[12px] uppercase tracking-[0.10em] text-[#6B6B6B] font-medium mb-1"
                                    style={{ fontFamily: 'var(--font-league-spartan)' }}>IBAN</p>
                                  <p className="font-mono text-[13px] text-[#0A0A0A]">{brand.iban}</p>
                                </div>
                                <div>
                                  <p className="text-[12px] uppercase tracking-[0.10em] text-[#6B6B6B] font-medium mb-1"
                                    style={{ fontFamily: 'var(--font-league-spartan)' }}>Kontoinhaber</p>
                                  <p className="text-[13px] text-[#0A0A0A]">{brand.bankAccountHolder || '—'}</p>
                                </div>
                              </div>
                            ) : (
                              <p className="text-[12px] text-[#6B6B6B] italic">Gespeicherte Bankdaten werden hier nicht angezeigt. Über „Bearbeiten“ kannst du neue eintragen.</p>
                            )}
                          </div>

                          <BrandShippingProfile brand={brand} onSaved={applyShippingPatch} />
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                )
              })}
            </tbody>
          </table>
        )}
      </SectionCard>

      {confirmSuspend && (
        <ActionDialog
          eyebrow="Marke sperren"
          orderLabel={confirmSuspend.brandName}
          error={actionError}
          submitLabel="Marke sperren"
          busyLabel="Wird gesperrt…"
          submitting={acting === confirmSuspend.id}
          submitColor="#7A5C1E"
          onSubmit={() => act(confirmSuspend.id, 'suspend').then(worked => { if (worked) setConfirmSuspend(null) })}
          onClose={() => setConfirmSuspend(null)}
        >
          <p className="text-[14px] leading-[1.6]" style={{ fontFamily: 'var(--font-league-spartan)', color: '#2D2D2D' }}>
            Die Produkte der Marke sind danach nicht mehr im Shop, und es werden keine neuen Auszahlungen
            für sie erzeugt. Schon erzeugte Auszahlungen bleiben offen: bitte im Tab „Auszahlungen“ prüfen. Mit „Entsperren“ machst du das rückgängig.
          </p>
        </ActionDialog>
      )}

      {confirmReject && (
        <ActionDialog
          eyebrow="Marke ablehnen"
          orderLabel={confirmReject.brandName}
          error={actionError}
          submitLabel="Marke ablehnen"
          busyLabel="Wird abgelehnt…"
          submitting={acting === confirmReject.id}
          submitColor="#8B1E3F"
          onSubmit={() => act(confirmReject.id, 'reject').then(worked => { if (worked) setConfirmReject(null) })}
          onClose={() => setConfirmReject(null)}
        >
          <p className="text-[14px] leading-[1.6]" style={{ fontFamily: 'var(--font-league-spartan)', color: '#2D2D2D' }}>
            Die Marke kann sich weiterhin nicht anmelden und bekommt darüber keine E-Mail. Mit „Genehmigen“ kannst du sie später noch freigeben.
          </p>
        </ActionDialog>
      )}

      {/* Financial slide-over panel */}
      {selectedBrand && (
        <BrandFinancialPanel
          brand={selectedBrand}
          totals={brandTotals}
          products={productsByBrand(selectedBrand.brandName)}
          sales={productSales}
          orders={orders}
          payouts={payouts}
          onClose={() => setSelectedBrand(null)}
        />
      )}
    </div>
  )
}
