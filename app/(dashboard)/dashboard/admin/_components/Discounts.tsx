'use client'

import { useState, useEffect, useMemo } from 'react'
import { Plus, Pencil, Power } from 'lucide-react'
import { discountsApi } from '@/lib/api'
import { DISCOUNT_STATE_OPTIONS, discountState, fmtDateTime, type DiscountState } from '@/lib/discountState'
import type { DiscountResponse } from '@/types/api'
import {
  PageHeader, KPIGrid, KPICell, SectionCard, EmptyState, Loader,
  FilterBar, SearchInput, SelectFilter, TH, TD, TableRow,
} from './shared'
import DiscountForm from './DiscountForm'
import DiscountActions, { RowAction } from './DiscountActions'
import { NOT_AVAILABLE } from './loadable'

type TypeFilter = 'all' | 'ADMIN' | 'BRAND'

const ADMIN_MAX_PERCENT = 10

const TONE_COLOR: Record<DiscountState['tone'], string> = {
  success: '#1A5A3C', warn: '#7A5C1E', error: '#8B1E3F', muted: '#6B6B6B',
}

function StateBadge({ state }: { state: DiscountState }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span
        className="inline-block w-1.5 h-1.5 rounded-full shrink-0"
        style={{ background: TONE_COLOR[state.tone] }}
      />
      <span
        className="text-[12px] uppercase tracking-[0.1em] font-medium text-[#2D2D2D]"
        style={{ fontFamily: 'var(--font-league-spartan)' }}
      >
        {state.label}
      </span>
    </span>
  )
}

function TypeBadge({ type }: { type: 'ADMIN' | 'BRAND' }) {
  const isAdmin = type === 'ADMIN'
  return (
    <span
      className="inline-block text-[12px] uppercase tracking-[0.06em] font-medium px-2 py-0.5 rounded-md border"
      style={{
        fontFamily: 'var(--font-league-spartan)',
        background: isAdmin ? 'rgba(55,14,77,0.08)' : '#F5F5F0',
        color: isAdmin ? '#370E4D' : '#2D2D2D',
        borderColor: isAdmin ? 'rgba(55,14,77,0.18)' : '#E8E8E8',
      }}
    >
      {type}
    </span>
  )
}

export default function Discounts() {
  const [items, setItems] = useState<DiscountResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all')
  const [stateFilter, setStateFilter] = useState('all')
  const [search, setSearch] = useState('')

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<DiscountResponse | null>(null)
  const [acting, setActing] = useState<number | null>(null)

  async function refresh() {
    setLoading(true)
    setError(null)
    try {
      const data = await discountsApi.admin.list()
      setItems(data)
    } catch {
      setError('Rabattcodes konnten nicht geladen werden.')
      setItems([])
    } finally {
      setLoading(false)
    }
  }

  // Initial data load on mount; refresh() is also invoked after mutations.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { refresh() }, [])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter(d => {
      if (typeFilter !== 'all' && d.type !== typeFilter) return false
      if (stateFilter !== 'all' && discountState(d).label !== stateFilter) return false
      if (q && !d.code.toLowerCase().includes(q) && !(d.brandName?.toLowerCase().includes(q))) return false
      return true
    })
  }, [items, typeFilter, stateFilter, search])

  // A failed load is never shown as 0.
  const figure = (value: number | string) => error ? NOT_AVAILABLE : loading ? '…' : value

  const counts = useMemo(() => ({
    total:    items.length,
    admin:    items.filter(d => d.type === 'ADMIN').length,
    brand:    items.filter(d => d.type === 'BRAND').length,
    active:   items.filter(d => discountState(d).works).length,
    used:     items.reduce((s, d) => s + d.usedCount, 0),
  }), [items])

  const showAnswer = (answer: DiscountResponse) =>
    setItems(prev => prev.map(x => x.id === answer.id ? answer : x))

  async function toggleActive(d: DiscountResponse) {
    const verb = d.active ? 'deaktivieren' : 'aktivieren'
    if (!confirm(`Code „${d.code}" wirklich ${verb}?`)) return
    setActing(d.id)
    try {
      showAnswer(await discountsApi.admin.update(d.id, { active: !d.active }))
    } catch {
      alert('Aktion fehlgeschlagen.')
    } finally {
      setActing(null)
    }
  }

  const FILTERS: { id: TypeFilter; label: string }[] = [
    { id: 'all',    label: error ? 'Alle' : `Alle (${counts.total})` },
    { id: 'ADMIN',  label: error ? 'Admin' : `Admin (${counts.admin})` },
    { id: 'BRAND',  label: error ? 'Marken' : `Marken (${counts.brand})` },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
       
        joined title="Rabatt"
        italicTitle="codes."
        sub="Plattformweite und marken-spezifische Codes verwalten."
        actions={
          <button
            onClick={() => { setEditing(null); setFormOpen(true) }}
            className="inline-flex items-center gap-2 h-9 px-4 rounded-lg text-[12px] font-medium text-white transition-all duration-200 hover:bg-[#4A1566]"
            style={{ fontFamily: 'var(--font-league-spartan)', background: '#370E4D', letterSpacing: '0.06em', textTransform: 'uppercase' }}
          >
            <Plus className="w-3.5 h-3.5" />
            Neuer Code
          </button>
        }
      />

      <KPIGrid>
        <KPICell accent label="Aktive Codes" value={figure(counts.active)} sub={error ? undefined : `${counts.total} gesamt`} />
        <KPICell label="Admin-Codes" value={figure(counts.admin)} sub={`Max. ${ADMIN_MAX_PERCENT}%`} />
        <KPICell label="Marken-Codes" value={figure(counts.brand)} sub="Brand Partner" />
        <KPICell label="Verwendungen" value={figure(counts.used)} sub="Gesamt eingelöst" />
      </KPIGrid>

      <div className="flex items-center gap-3 flex-wrap">
        <FilterBar options={FILTERS} value={typeFilter} onChange={v => setTypeFilter(v as TypeFilter)} />
        <SelectFilter
          value={stateFilter}
          onChange={setStateFilter}
          options={DISCOUNT_STATE_OPTIONS}
        />
        <div className="flex-1 min-w-[200px] max-w-xs">
          <SearchInput value={search} onChange={setSearch} placeholder="Code oder Marke suchen…" />
        </div>
      </div>

      <SectionCard title="Rabattcodes" count={error ? undefined : visible.length}>
        {loading ? (
          <Loader />
        ) : error ? (
          <div className="py-12 text-center">
            <p className="text-[13px] text-[#8B1E3F]" style={{ fontFamily: 'var(--font-league-spartan)' }}>{error}</p>
          </div>
        ) : visible.length === 0 ? (
          <EmptyState message="Keine Rabattcodes gefunden." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <TH>Code</TH>
                  <TH>Typ</TH>
                  <TH>Prozent</TH>
                  <TH>Gültigkeit</TH>
                  <TH>Verwendet</TH>
                  <TH>Status</TH>
                  <TH>Aktionen</TH>
                </tr>
              </thead>
              <tbody>
                {visible.map(d => (
                  <TableRow key={d.id}>
                    <TD>
                      <div className="flex flex-col gap-0.5">
                        <span
                          className="font-mono text-[13px] font-semibold text-[#0A0A0A]"
                        >
                          {d.code}
                        </span>
                        {d.brandName && (
                          <span
                            className="text-[12px] text-[#6B6B6B]"
                            style={{ fontFamily: 'var(--font-league-spartan)' }}
                          >
                            {d.brandName}
                          </span>
                        )}
                      </div>
                    </TD>
                    <TD><TypeBadge type={d.type} /></TD>
                    <TD>
                      <span className="font-semibold text-[#0A0A0A] tabular-nums">
                        {(d.percent * 100).toFixed(1).replace(/\.0$/, '')}%
                      </span>
                    </TD>
                    <TD className="text-[#6B6B6B]">
                      <span className="text-[12px] tabular-nums">
                        {fmtDateTime(d.validFrom)} → {fmtDateTime(d.validUntil)}
                      </span>
                    </TD>
                    <TD className="text-[#2D2D2D]">
                      <span className="tabular-nums">
                        {d.usedCount} / {d.maxUses != null ? d.maxUses : '∞'}
                      </span>
                    </TD>
                    <TD>
                      <StateBadge state={discountState(d)} />
                      {d.rejectionReason && (
                        <p className="text-[12px] text-[#6B6B6B] mt-0.5 max-w-[260px] break-words" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                          Grund: {d.rejectionReason}
                        </p>
                      )}
                    </TD>
                    <TD>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {d.type === 'BRAND' ? (
                          <DiscountActions discount={d} onDecided={showAnswer} onOutdated={refresh} />
                        ) : (
                          <>
                            <RowAction variant="ghost" onClick={() => { setEditing(d); setFormOpen(true) }} title="Bearbeiten">
                              <Pencil className="w-3 h-3" />
                              Bearbeiten
                            </RowAction>
                            <RowAction
                              variant={d.active ? 'danger' : 'success'}
                              disabled={acting === d.id}
                              onClick={() => toggleActive(d)}
                            >
                              <Power className="w-3 h-3" />
                              {d.active ? 'Deaktivieren' : 'Aktivieren'}
                            </RowAction>
                          </>
                        )}
                        {/* Kein Löschen — das Backend hat keinen DELETE-Endpoint, Codes werden deaktiviert */}
                      </div>
                    </TD>
                  </TableRow>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <DiscountForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        initial={editing}
        maxPercent={ADMIN_MAX_PERCENT}
        isAdmin
        onCreate={dto => discountsApi.admin.create(dto)}
        onUpdate={(id, dto) => discountsApi.admin.update(id, dto)}
        onSaved={refresh}
      />
    </div>
  )
}
