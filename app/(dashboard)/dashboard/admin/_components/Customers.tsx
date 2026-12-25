'use client'

import React, { useState, useEffect, useMemo } from 'react'
import { adminApi } from '@/lib/api'
import type { AdminCustomer, ApiOrder } from '@/types/api'
import { PageHeader, KPIGrid, KPICell, SectionCard, StatusBadge, EmptyState, Loader, FilterBar, SearchInput, SelectFilter, TH, TD, TableRow, fmt, fmtEur, dailyCounts, weekDeltaStr } from './shared'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { ADMIN_CUSTOMERS_PAGE } from '@/lib/api/modules/adminApi'
import { customerSpending, paidOrdersByBuyer, returningBuyers, type CustomerSpending } from '@/lib/customerSpending'
import { NOT_AVAILABLE } from './loadable'

type Filter      = 'all' | 'active' | 'suspended' | 'new'
type SpendFilter = 'all' | 'none' | 'low' | 'mid' | 'high' | 'vip'
type SortBy      = 'newest' | 'oldest' | 'spend_desc' | 'spend_asc' | 'orders_desc' | 'name'

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all',       label: 'Alle' },
  { id: 'new',       label: 'Neu (7d)' },
  { id: 'active',    label: 'Aktiv' },
  { id: 'suspended', label: 'Gesperrt' },
]

const SPEND_FILTER_OPTIONS = [
  { value: 'all',  label: 'Alle Ausgaben' },
  { value: 'none', label: 'Kein Kauf' },
  { value: 'low',  label: '< €100' },
  { value: 'mid',  label: '€100 – €499' },
  { value: 'high', label: '€500 – €999' },
  { value: 'vip',  label: 'VIP ≥ €1.000' },
]

const SORT_OPTIONS = [
  { value: 'newest',      label: 'Neueste zuerst' },
  { value: 'oldest',      label: 'Älteste zuerst' },
  { value: 'spend_desc',  label: 'Meiste Ausgaben ↓' },
  { value: 'spend_asc',   label: 'Wenigste Ausgaben ↑' },
  { value: 'orders_desc', label: 'Meiste Bestellungen ↓' },
  { value: 'name',        label: 'Name A–Z' },
]

function inSpendRange(spending: CustomerSpending, filter: SpendFilter): boolean {
  if (filter === 'all')  return true
  if (filter === 'none') return spending.kind === 'none'
  if (spending.kind !== 'known') return false
  const { total } = spending
  switch (filter) {
    case 'low':  return total < 100
    case 'mid':  return total >= 100 && total < 500
    case 'high': return total >= 500 && total < 1000
    case 'vip':  return total >= 1000
  }
}

const countOf = (s: CustomerSpending) => s.kind === 'none' ? 0 : s.count

/** By amount, unknown amounts last in both directions. */
function bySpending(a: CustomerSpending, b: CustomerSpending, direction: 1 | -1): number {
  if (a.kind === 'unknown' || b.kind === 'unknown') return Number(a.kind === 'unknown') - Number(b.kind === 'unknown')
  const amount = (s: typeof a) => s.kind === 'known' ? s.total : 0
  return direction * (amount(a) - amount(b))
}

/** `orders` is null when they could not be loaded. */
export default function Customers({ orders }: { orders: ApiOrder[] | null }) {
  const [customers, setCustomers] = useState<AdminCustomer[] | null>(null)
  const [loading, setLoading]     = useState(true)
  const [filter, setFilter]           = useState<Filter>('all')
  const [spendFilter, setSpendFilter] = useState<SpendFilter>('all')
  const [sortBy, setSortBy]           = useState<SortBy>('newest')
  const [search, setSearch]           = useState('')
  const [expanded, setExpanded]       = useState<string | null>(null)
  // Captured once at mount so the "last 7 / 30 days" cut-offs below stay stable across
  // re-renders instead of jumping whenever unrelated state changes (react-hooks/purity).
  const [nowMs] = useState(() => Date.now())

  useEffect(() => {
    adminApi.customers.getAll().catch(() => null).then(setCustomers).finally(() => setLoading(false))
  }, [])

  const rows = useMemo(() => {
    const paid = paidOrdersByBuyer(orders ?? [])
    return (customers ?? []).map(customer => ({ customer, spending: customerSpending(customer, paid) }))
  }, [customers, orders])

  const visible = useMemo(() => {
    const q = search.toLowerCase()
    const cutoff7d = new Date(nowMs - 7 * 86400000)
    const filtered = rows.filter(({ customer: c, spending }) => {
      const matchSearch = !q || c.email.toLowerCase().includes(q) || c.firstName?.toLowerCase().includes(q) || c.lastName?.toLowerCase().includes(q)
      if (!matchSearch) return false
      if (filter === 'active')    return c.status !== 'SUSPENDED' && c.status !== 'DEACTIVATED'
      if (filter === 'suspended') return c.status === 'SUSPENDED'
      if (filter === 'new')       return c.createdAt ? new Date(c.createdAt) > cutoff7d : false
      return inSpendRange(spending, spendFilter)
    })
    return [...filtered].sort((x, y) => {
      if (sortBy === 'spend_desc')  return bySpending(x.spending, y.spending, -1)
      if (sortBy === 'spend_asc')   return bySpending(x.spending, y.spending, 1)
      if (sortBy === 'orders_desc') return countOf(y.spending) - countOf(x.spending)
      const a = x.customer, b = y.customer
      if (sortBy === 'oldest')      return new Date(a.createdAt ?? 0).getTime() - new Date(b.createdAt ?? 0).getTime()
      if (sortBy === 'name') {
        const na = [a.firstName, a.lastName].filter(Boolean).join(' ')
        const nb = [b.firstName, b.lastName].filter(Boolean).join(' ')
        return na.localeCompare(nb, 'de')
      }
      return new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime()
    })
  }, [rows, search, filter, spendFilter, sortBy, nowMs])

  const kpiData = useMemo(() => {
    if (!customers) return null
    const now = new Date()
    const y = now.getFullYear(), m = now.getMonth()
    const prevY = m === 0 ? y - 1 : y
    const prevM = m === 0 ? 11 : m - 1

    const inMonth = (s?: string, ty = y, tm = m) => {
      if (!s) return false
      const d = new Date(s); return d.getFullYear() === ty && d.getMonth() === tm
    }

    const newMTD  = customers.filter(c => inMonth(c.createdAt)).length
    const newPrev = customers.filter(c => inMonth(c.createdAt, prevY, prevM)).length

    const buyers = rows.filter(r => r.spending.kind !== 'none')
    const known  = rows.flatMap(r => r.spending.kind === 'known' ? [r.spending.total] : [])
    const complete = known.length === buyers.length && customers.length < ADMIN_CUSTOMERS_PAGE

    const customerSpark = dailyCounts(customers.filter(c => !!c.createdAt) as { createdAt: string }[])

    return {
      total: customers.length,
      active: customers.filter(c => c.status !== 'SUSPENDED' && c.status !== 'DEACTIVATED').length,
      newMTD,
      newDelta: weekDeltaStr(newMTD, newPrev),
      buyingCount: buyers.length,
      avgLTV: complete && buyers.length > 0 ? known.reduce((sum, v) => sum + v, 0) / buyers.length : null,
      customerSpark,
    }
  }, [customers, rows])

  const retention = useMemo(() => orders && returningBuyers(orders, nowMs), [orders, nowMs])

  function ltvText(): string {
    if (kpiData?.buyingCount === 0) return '—'
    return kpiData?.avgLTV == null ? NOT_AVAILABLE : `€ ${Math.round(kpiData.avgLTV).toLocaleString('de-DE')}`
  }

  function retentionText(): string {
    if (!retention) return NOT_AVAILABLE
    return retention.before > 0 ? `${Math.round((retention.returned / retention.before) * 100)}%` : '—'
  }

  return (
    <div className="space-y-5">
      <PageHeader
       
        joined title="Kunden"
        italicTitle="verwaltung."
      />

      <KPIGrid>
        <KPICell
          label="Kunden gesamt"
          value={loading ? '…' : kpiData?.total ?? NOT_AVAILABLE}
          sub={kpiData ? `${kpiData.active} aktiv` : undefined}
          spark={kpiData?.customerSpark}
        />
        <KPICell accent
          label="Neu (MTD)"
          value={loading ? '…' : kpiData?.newMTD ?? NOT_AVAILABLE}
          sub="Neukunden diesen Monat"
          delta={kpiData?.newDelta}
          period="vs. Vormonat"
        />
        <KPICell
          label="Ø LTV"
          value={loading ? '…' : ltvText()}
          sub={kpiData ? `${kpiData.buyingCount} Käufer mit Bestellungen` : undefined}
        />
        <KPICell
          label="30d-Retention"
          value={retentionText()}
          sub={retention ? (retention.before > 0 ? `${retention.before} Käufer im Vormonat` : 'Noch keine Daten') : undefined}
        />
      </KPIGrid>

      <div className="flex items-center gap-3 flex-wrap">
        <FilterBar options={FILTERS} value={filter} onChange={v => { setFilter(v as Filter); setSpendFilter('all') }} />
        <SelectFilter
          value={spendFilter}
          onChange={v => { setSpendFilter(v as SpendFilter); setFilter('all') }}
          options={SPEND_FILTER_OPTIONS}
        />
        <SelectFilter
          value={sortBy}
          onChange={v => setSortBy(v as SortBy)}
          options={SORT_OPTIONS}
        />
        <div className="flex-1 min-w-[200px] max-w-xs">
          <SearchInput value={search} onChange={setSearch} placeholder="Name oder E-Mail suchen…" />
        </div>
      </div>

      <SectionCard
        title="Kunden"
        count={customers ? visible.length : undefined}
        note="Ausgaben: inkl. USt und Versand, nach Erstattungen. Ausgeschlossene Testbestellungen zählen hier mit, deshalb kann die Summe höher sein als der Gesamtumsatz. „Nicht verfügbar“ heißt, dass sich der genaue Betrag nicht berechnen lässt."
      >
        {loading ? <Loader /> : !customers ? <EmptyState message="Kunden konnten nicht geladen werden." /> : visible.length === 0 ? <EmptyState message="Keine Kunden gefunden." /> : (
          <table className="w-full">
            <thead>
              <tr>
                <TH>ID</TH>
                <TH>Name</TH>
                <TH>E-Mail</TH>
                <TH>Land</TH>
                <TH>Ausgaben</TH>
                <TH>Registriert</TH>
                <TH>Status</TH>
                <TH>Aktionen</TH>
              </tr>
            </thead>
            <tbody>
              {visible.map(({ customer: c, spending }) => (
                <React.Fragment key={c.id}>
                  <TableRow>
                    <TD className="font-mono text-[12px] text-[#6B6B6B]">
                      {String(c.id || c.userId || '').slice(0, 8).toUpperCase()}
                    </TD>
                    <TD className="font-medium text-[#0A0A0A]">
                      {[c.firstName, c.lastName].filter(Boolean).join(' ') || '—'}
                    </TD>
                    <TD className="text-[#6B6B6B]">{c.email}</TD>
                    <TD className="text-[#6B6B6B]">{c.country || '—'}</TD>
                    <TD>
                      {spending.kind === 'none' ? <span className="text-[12px] text-[#767676]">—</span> : (
                        <div style={{ fontFamily: 'var(--font-league-spartan)' }}>
                          <span className="text-[13px] font-medium text-[#0A0A0A]">{spending.kind === 'known' ? fmtEur(spending.total) : NOT_AVAILABLE}</span>
                          <span className="text-[12px] text-[#6B6B6B] ml-1">{spending.count}×</span>
                        </div>
                      )}
                    </TD>
                    <TD className="text-[#6B6B6B]">{c.createdAt ? fmt(c.createdAt) : '—'}</TD>
                    <TD>
                      <StatusBadge status={c.status ?? 'ACTIVE'} />
                    </TD>
                    <TD>
                      {/* Suspend/deactivate removed — the backend has no customer-status endpoint */}
                      <button
                        onClick={() => setExpanded(expanded === c.id ? null : c.id)}
                        className="p-1.5 rounded-lg hover:bg-[#F5F5F0] text-[#6B6B6B] hover:text-[#6B6B6B] transition-all duration-200"
                      >
                        {expanded === c.id
                          ? <ChevronUp className="w-3.5 h-3.5" />
                          : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </TD>
                  </TableRow>

                  {expanded === c.id && (
                    <tr className="border-b border-[#F0F0EB]" style={{ background: '#F8F8F5' }}>
                      <td colSpan={8} className="px-6 py-5">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                          <div>
                            <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] font-medium mb-1.5">Kunden-ID</p>
                            <p className="font-mono text-[12px] text-[#2D2D2D]">{String(c.id || c.userId || '—')}</p>
                          </div>
                          <div>
                            <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] font-medium mb-1.5">E-Mail</p>
                            <p className="text-[13px] text-[#0A0A0A]">{c.email}</p>
                          </div>
                          <div>
                            <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] font-medium mb-1.5">Registriert</p>
                            <p className="text-[13px] text-[#0A0A0A]">{c.createdAt ? fmt(c.createdAt) : '—'}</p>
                          </div>
                          <div className="col-span-3 pt-3 border-t border-[#EBEBEB]">
                            <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] font-medium mb-2">Bestellhistorie / Lifetime Value</p>
                            {spending.kind === 'none' ? (
                              <p className="text-[12px] text-[#6B6B6B]">Noch keine bezahlten Bestellungen</p>
                            ) : (
                              <div className="flex items-center gap-5">
                                <div>
                                  <span className="text-[18px] font-semibold text-[#0A0A0A]"
                                    style={{ fontFamily: 'var(--font-league-spartan)' }}>
                                    {spending.count}
                                  </span>
                                  <span className="text-[12px] text-[#6B6B6B] ml-1.5">
                                    Bestellung{spending.count !== 1 ? 'en' : ''}
                                  </span>
                                </div>
                                <div className="w-px h-6 bg-[#E8E8E8]" />
                                <div>
                                  <span className="text-[18px] font-semibold text-[#0A0A0A]"
                                    style={{ fontFamily: 'var(--font-league-spartan)' }}>
                                    {spending.kind === 'known' ? fmtEur(spending.total) : NOT_AVAILABLE}
                                  </span>
                                  <span className="text-[12px] text-[#6B6B6B] ml-1.5">Lifetime Value</span>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        )}
      </SectionCard>
    </div>
  )
}
