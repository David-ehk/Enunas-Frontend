'use client'

import React, { useState, useEffect, useMemo, useRef } from 'react'
import { settlementApi, adminApi, FetchError } from '@/lib/api'
import type { SettlementRow, SettlementDashboard } from '@/lib/api'
import type { AdminPayout, ApiOrder } from '@/types/api'
import { paymentAlertsApi, alertsByBrand, alertBookingText, paymentAlertCopy } from '@/lib/api/modules/paymentAlertsApi'
import type { PaymentAlert } from '@/lib/api/modules/paymentAlertsApi'
import { NOT_AVAILABLE } from './loadable'
import { ALERTS_NOT_LOADED, AlertTypeBadge, fmtDetectedAt } from './PaymentAlerts'
import {
  PageHeader, SectionCard, EmptyState, Loader, TH, TD, TableRow,
  KPIGrid, KPICell, StatusBadge, ActionDialog, fmt,
} from './shared'
import { Copy, Check, X, ChevronDown, ChevronUp, AlertTriangle, History, Info, RefreshCw, Banknote, Zap, CheckCircle, XCircle } from 'lucide-react'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtEurDe(v: number): string {
  return new Intl.NumberFormat('de-DE', {
    style: 'currency', currency: 'EUR',
    minimumFractionDigits: 2, maximumFractionDigits: 2,
  }).format(v)
}

function getDefaultPeriod(): string {
  const now = new Date()
  const d = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function getCurrentPeriod(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

function isPeriodOpen(period: string): boolean {
  const [y, m] = period.split('-').map(Number)
  const now = new Date()
  return y > now.getFullYear() || (y === now.getFullYear() && m >= now.getMonth() + 1)
}

function fmtPeriodLabel(period: string): string {
  const [y, m] = period.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleString('de-DE', { month: 'long', year: 'numeric' })
}

function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  try {
    const d = new Date(iso)
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
  } catch { return '—' }
}

// DE: 19 % USt. EU: reverse charge, listed in the ZM. NON_EU: not taxable in Germany, never in the ZM.
// A backend without `euBrand` leaves every foreign brand in the EU case, as before.
type TaxCase = 'DE' | 'EU' | 'NON_EU'
const taxCase = (row: SettlementRow): TaxCase =>
  row.domestic ? 'DE' : row.euBrand === false ? 'NON_EU' : 'EU'

const ENUNAS_VAT_ID = 'DE463881719' // as in the Impressum
const RC_WORDING = 'Steuerschuldnerschaft des Leistungsempfängers'

/** The EU invoice is due on the 15th of the month after the period. */
function invoiceDueDate(period: string): string {
  const [y, m] = period.split('-').map(Number)
  return new Date(y, m, 15).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

function CopyLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span>{label}: <span className="font-medium text-[#0A0A0A]">{value}</span></span>
      <CopyBtn value={value} label={label} />
    </div>
  )
}

// ─── Local archive (browser only) ─────────────────────────────────────────────

const LS_OPEN_KEY    = 'enunas_admin_settlements_open'
const LS_SETTLED_KEY = 'enunas_admin_settlements_settled'
const LS_TREND_KEY   = 'enunas_admin_settlements_trend'
const LS_VER_KEY     = 'enunas_admin_settlements_ver'

// Settled rows are only archived here — the backend has no settled-listing endpoint.
function getArchive(p: string): SettlementRow[] {
  try {
    const map = JSON.parse(localStorage.getItem(LS_SETTLED_KEY) ?? '{}') as Record<string, SettlementRow[]>
    return map[p] ?? []
  } catch { return [] }
}

function persistSettled(row: SettlementRow, p: string, invoiceRef: string) {
  try {
    const settledMap = JSON.parse(localStorage.getItem(LS_SETTLED_KEY) ?? '{}') as Record<string, SettlementRow[]>
    settledMap[p] = [
      ...(settledMap[p] ?? []).filter(r => r.brandId !== row.brandId),
      { ...row, settled: true, settledAt: new Date().toISOString(), invoiceReference: invoiceRef || null },
    ]
    localStorage.setItem(LS_SETTLED_KEY, JSON.stringify(settledMap))
  } catch { /* ignore */ }
}

// ─── Copy button ──────────────────────────────────────────────────────────────

function CopyBtn({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false)
  function copy() {
    navigator.clipboard.writeText(value).then(() => {
      setDone(true); setTimeout(() => setDone(false), 1500)
    })
  }
  return (
    <button onClick={copy} title={`${label} kopieren`}
      className="inline-flex items-center justify-center w-6 h-6 rounded transition-all duration-150"
      style={{ color: done ? '#1A5A3C' : '#C0C0BC' }}
      onMouseEnter={e => { if (!done) e.currentTarget.style.color = '#370E4D' }}
      onMouseLeave={e => { if (!done) e.currentTarget.style.color = '#C0C0BC' }}>
      {done ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
    </button>
  )
}

// ─── Document type badge ──────────────────────────────────────────────────────

function DocTypeBadge({ row }: { row: SettlementRow }) {
  if (row.isCreditNote) {
    return (
      <span className="inline-block text-[12px] uppercase tracking-[0.1em] font-medium px-2 py-0.5 rounded-md border"
        style={{ fontFamily: 'var(--font-league-spartan)', background: 'rgba(139,30,63,0.08)', color: '#8B1E3F', borderColor: 'rgba(139,30,63,0.2)' }}>
        Rechnungskorrektur
      </span>
    )
  }
  if (taxCase(row) === 'NON_EU') {
    return (
      <span className="inline-block text-[12px] uppercase tracking-[0.1em] font-medium px-2 py-0.5 rounded-md border"
        style={{ fontFamily: 'var(--font-league-spartan)', background: 'rgba(55,14,77,0.08)', color: '#370E4D', borderColor: 'rgba(55,14,77,0.2)' }}>
        Drittland
      </span>
    )
  }
  if (!row.domestic) {
    return (
      <span className="inline-block text-[12px] uppercase tracking-[0.1em] font-medium px-2 py-0.5 rounded-md border"
        style={{ fontFamily: 'var(--font-league-spartan)', background: 'rgba(122,92,30,0.08)', color: '#7A5C1E', borderColor: 'rgba(122,92,30,0.2)' }}>
        Reverse Charge
      </span>
    )
  }
  return (
    <span className="inline-block text-[12px] uppercase tracking-[0.1em] font-medium px-2 py-0.5 rounded-md border"
      style={{ fontFamily: 'var(--font-league-spartan)', background: 'rgba(26,90,60,0.08)', color: '#1A5A3C', borderColor: 'rgba(26,90,60,0.2)' }}>
      Inland · 19 % USt
    </span>
  )
}

// ─── Payout type badge ─────────────────────────────────────────────────────────

function PayoutTypeBadge({ type }: { type: string }) {
  const isShipping = type === 'SHIPPING'
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className="inline-block w-1.5 h-1.5 rounded-full shrink-0" style={{ background: isShipping ? '#1A5A3C' : '#370E4D' }} />
      <span
        className="text-[12px] uppercase tracking-[0.1em] font-medium text-[#2D2D2D]"
        style={{ fontFamily: 'var(--font-league-spartan)' }}
      >
        {isShipping ? 'Versand' : 'Umsatz'}
      </span>
    </span>
  )
}

// ─── Platform-wide P&L row ────────────────────────────────────────────────────

function SumRow({ label, value, bold, accent, muted }: {
  label: string; value: number; bold?: boolean; accent?: boolean; muted?: boolean
}) {
  return (
    <div className="flex items-center justify-between">
      <span
        className={bold ? 'font-semibold' : ''}
        style={{ fontFamily: 'var(--font-league-spartan)', fontSize: '12px', color: muted ? '#6B6B6B' : '#2D2D2D' }}
      >
        {label}
      </span>
      <span
        className={`tabular-nums ${bold ? 'font-bold' : 'font-medium'}`}
        style={{
          fontFamily: 'var(--font-league-spartan)',
          fontSize: bold ? '14px' : '13px',
          color: accent ? '#370E4D' : value < 0 ? '#8B1E3F' : '#0A0A0A',
        }}
      >
        {value < 0 ? `−${fmtEurDe(Math.abs(value))}` : fmtEurDe(value)}
      </span>
    </div>
  )
}

// ─── Confirmation dialog ──────────────────────────────────────────────────────

function CheckItem({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-2">
      <Check className="w-3.5 h-3.5 text-[#1A5A3C] shrink-0 mt-0.5" />
      <p className="text-[13px] text-[#2D2D2D] leading-snug" style={{ fontFamily: 'var(--font-league-spartan)' }}>{text}</p>
    </div>
  )
}

interface ConfirmDialogProps {
  row: SettlementRow; period: string
  onConfirm: (ref: string) => void; onCancel: () => void; submitting: boolean
}

function ConfirmDialog({ row, period, onConfirm, onCancel, submitting }: ConfirmDialogProps) {
  const [ref, setRef] = useState('')
  const negPayout = row.payoutAmount < 0
  const tax = taxCase(row)
  const missingRef = !ref.trim()
  const close = submitting ? () => {} : onCancel

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px]" onClick={close} />
      <div className="fixed inset-0 z-50 flex items-center justify-center px-4 pointer-events-none">
        <div className="pointer-events-auto w-full max-w-[480px] bg-[#F8F8F5] rounded-2xl overflow-hidden shadow-[0_20px_60px_rgba(0,0,0,0.25)]"
          onClick={e => e.stopPropagation()}>
          <div className="flex items-start justify-between px-7 pt-6 pb-5 bg-white border-b border-[#EBEBEB]">
            <div>
              <p className="text-[12px] uppercase tracking-[0.06em] font-medium text-[#6B6B6B] mb-1.5"
                style={{ fontFamily: 'var(--font-league-spartan)' }}>
                Abrechnung bestätigen · {fmtPeriodLabel(period)}
              </p>
              <h2 style={{ fontFamily: 'var(--font-cormorant)', fontSize: 22, fontWeight: 300, color: '#0A0A0A', lineHeight: 1 }}>
                {row.brandName}
              </h2>
              <p className="mt-1 text-[12px] text-[#6B6B6B]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                Provision {fmtEurDe(row.commissionGross)} · Auszahlung {fmtEurDe(row.payoutAmount)}
              </p>
            </div>
            <button onClick={close} className="p-2 rounded-xl text-[#6B6B6B] hover:text-[#0A0A0A] hover:bg-[#F0F0EB] transition-all duration-200">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="px-7 py-5 space-y-4">
            <div className="space-y-2.5">
              <CheckItem text={
                row.isCreditNote ? 'Rechnungskorrektur in lexoffice erstellt'
                  : tax === 'DE' ? 'Provisionsrechnung inkl. 19 % USt in lexoffice erstellt'
                  : tax === 'EU' ? 'Rechnung netto (Reverse Charge) in lexoffice erstellt'
                  : 'Rechnung netto ohne deutsche USt in lexoffice erstellt'
              } />
              {!negPayout && <CheckItem text="Auszahlungen der Marke im Tab „Auszahlungen“ kontrolliert" />}
              {negPayout && (
                <div className="flex items-start gap-2.5 text-[12px] text-[#7A5C1E] px-3 py-2.5 rounded-lg bg-[#7A5C1E]/8 border border-[#7A5C1E]/25"
                  style={{ fontFamily: 'var(--font-league-spartan)' }}>
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  Negativer Betrag — kein SEPA-Ausgang. Wird über outstandingDebt verrechnet.
                </div>
              )}
            </div>

            {tax === 'EU' && (
              <div className="space-y-1.5 text-[12px] text-[#5C4515] px-3 py-2.5 rounded-lg border"
                style={{ fontFamily: 'var(--font-league-spartan)', background: 'rgba(122,92,30,0.04)', borderColor: 'rgba(122,92,30,0.2)' }}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[#0A0A0A]">{RC_WORDING}</span>
                  <CopyBtn value={RC_WORDING} label="Hinweistext" />
                </div>
                <CopyLine label="USt-IdNr. Enunas" value={ENUNAS_VAT_ID} />
                {row.vatId
                  ? <CopyLine label="USt-IdNr. Brand" value={row.vatId} />
                  : <p className="text-[#8B1E3F]">⚠ USt-IdNr. der Brand fehlt — ohne sie keine Reverse-Charge-Rechnung.</p>}
                <p>Rechnung fällig bis {invoiceDueDate(period)}. Umsatz in die ZM (§ 18a UStG).</p>
              </div>
            )}
            {tax === 'NON_EU' && (
              <p className="text-[12px] text-[#370E4D] px-3 py-2.5 rounded-lg border border-[#370E4D]/20"
                style={{ fontFamily: 'var(--font-league-spartan)' }}>
                Leistung in Deutschland nicht steuerbar — nicht in die ZM. Hinweistext mit dem Steuerberater klären.
              </p>
            )}

            <div>
              <label className="block text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] font-medium mb-1.5"
                style={{ fontFamily: 'var(--font-league-spartan)' }}>
                Rechnungsnummer aus lexoffice (Pflicht)
              </label>
              <input type="text" value={ref} onChange={e => setRef(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !submitting && !missingRef) onConfirm(ref) }}
                placeholder="LEX-2026-06-001"
                className="w-full text-[14px] border border-[#E8E8E8] bg-white rounded-lg px-3.5 py-2.5 focus:outline-none focus:border-[#370E4D]/40 transition-all duration-200 placeholder:text-[#767676]"
                style={{ fontFamily: 'var(--font-league-spartan)' }} />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 px-7 py-4 bg-white border-t border-[#EBEBEB]">
            <button onClick={close} type="button"
              className="h-9 px-4 rounded-lg text-[12px] font-medium text-[#6B6B6B] border border-[#E8E8E8] hover:bg-[#F5F5F0] transition-all duration-200"
              style={{ fontFamily: 'var(--font-league-spartan)', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
              Abbrechen
            </button>
            <button onClick={() => onConfirm(ref)} disabled={submitting || missingRef} type="button"
              className="h-9 px-5 rounded-lg text-[12px] font-medium text-white transition-all duration-200 disabled:opacity-40 hover:bg-[#4A1566]"
              style={{ fontFamily: 'var(--font-league-spartan)', background: '#370E4D', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
              {submitting ? 'Wird markiert…' : 'Als abgerechnet markieren'}
            </button>
          </div>
        </div>
      </div>
    </>
  )
}

// ─── Toast ────────────────────────────────────────────────────────────────────

interface ToastState { msg: string; variant: 'success' | 'warn' | 'error' }

function Toast({ toast, onDismiss }: { toast: ToastState; onDismiss: () => void }) {
  const colors = {
    success: { bg: 'rgba(26,90,60,0.06)',   border: 'rgba(26,90,60,0.2)',   text: '#1A5A3C' },
    warn:    { bg: 'rgba(122,92,30,0.06)',  border: 'rgba(122,92,30,0.2)',  text: '#7A5C1E' },
    error:   { bg: 'rgba(139,30,63,0.06)', border: 'rgba(139,30,63,0.2)', text: '#8B1E3F' },
  }
  const c = colors[toast.variant]
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3 rounded-xl border text-[13px]"
      style={{ fontFamily: 'var(--font-league-spartan)', background: c.bg, borderColor: c.border, color: c.text }}>
      <span>{toast.msg}</span>
      <button onClick={onDismiss}><X className="w-3.5 h-3.5" /></button>
    </div>
  )
}

// ─── History table row ────────────────────────────────────────────────────────

function HistoryTableRow({ row }: { row: SettlementRow }) {
  const negComm = row.commissionGross < 0
  return (
    <TableRow>
      <TD>
        <p className="text-[14px] font-semibold text-[#0A0A0A]" style={{ fontFamily: 'var(--font-league-spartan)' }}>{row.brandName}</p>
        <p className="text-[12px] text-[#6B6B6B] font-mono mt-0.5">#{row.brandId}</p>
      </TD>
      <TD><DocTypeBadge row={row} /></TD>
      <TD className="text-right">
        <span className={`tabular-nums text-[14px] font-semibold ${negComm ? 'text-[#8B1E3F]' : 'text-[#0A0A0A]'}`}
          style={{ fontFamily: 'var(--font-league-spartan)' }}>
          {fmtEurDe(row.commissionNet)}
        </span>
      </TD>
      <TD className="text-right">
        <span className="tabular-nums text-[14px] text-[#6B6B6B]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
          {fmtEurDe(row.commissionVat)}
        </span>
      </TD>
      <TD className="text-right">
        <span className={`tabular-nums text-[14px] font-bold ${negComm ? 'text-[#8B1E3F]' : 'text-[#0A0A0A]'}`}
          style={{ fontFamily: 'var(--font-league-spartan)' }}>
          {fmtEurDe(row.commissionGross)}
        </span>
      </TD>
      <TD className="text-right">
        <span className="tabular-nums text-[14px] text-[#6B6B6B]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
          {row.shippingRevenue != null ? fmtEurDe(row.shippingRevenue) : '—'}
        </span>
      </TD>
      <TD className="text-right">
        <span className={`tabular-nums text-[14px] font-bold ${row.payoutAmount < 0 ? 'text-[#8B1E3F]' : 'text-[#1A5A3C]'}`}
          style={{ fontFamily: 'var(--font-league-spartan)' }}>
          {fmtEurDe(row.payoutAmount)}
        </span>
        {row.payoutAmount <= 0 && (
          <p className="text-[12px] text-[#8B1E3F] text-right mt-0.5" style={{ fontFamily: 'var(--font-league-spartan)' }}>kein SEPA</p>
        )}
      </TD>
      <TD><p className="text-[12px] font-mono text-[#6B6B6B]">{fmtDateTime(row.settledAt)}</p></TD>
      <TD>
        {row.invoiceReference ? (
          <div className="flex items-center gap-1">
            <span className="text-[13px] font-mono text-[#2D2D2D]">{row.invoiceReference}</span>
            <CopyBtn value={row.invoiceReference} label="Referenz" />
          </div>
        ) : (
          <span className="text-[12px] text-[#767676]" style={{ fontFamily: 'var(--font-league-spartan)' }}>—</span>
        )}
      </TD>
    </TableRow>
  )
}

// ─── Open settlement row ──────────────────────────────────────────────────────

function SettlementTableRow({ row, periodOpen, onMark, isSepa }: {
  row: SettlementRow; periodOpen: boolean; onMark: () => void; isSepa: boolean
}) {
  const negComm = row.commissionGross < 0
  return (
    <TableRow>
      <TD>
        <p className="text-[14px] font-semibold text-[#0A0A0A]" style={{ fontFamily: 'var(--font-league-spartan)' }}>{row.brandName}</p>
        <p className="text-[12px] text-[#6B6B6B] font-mono mt-0.5">#{row.brandId}</p>
      </TD>
      <TD>
        <div className="space-y-1.5">
          <DocTypeBadge row={row} />
          {row.isCreditNote && (
            <p className="text-[12px] text-[#8B1E3F] leading-snug" style={{ fontFamily: 'var(--font-league-spartan)' }}>
              Mehr Refunds als Umsatz — Rechnungskorrektur erstellen.
            </p>
          )}
          {taxCase(row) === 'EU' && !row.isCreditNote && (
            <p className="text-[12px] text-[#7A5C1E] leading-snug" style={{ fontFamily: 'var(--font-league-spartan)' }}>
              Netto-Rechnung, kein USt-Ausweis, Reverse-Charge-Hinweis Pflicht.
            </p>
          )}
        </div>
      </TD>
      <TD>
        <div className="space-y-1">
          {row.vatId ? (
            <div className="flex items-center gap-1">
              <span className="text-[13px] font-mono text-[#2D2D2D]">{row.vatId}</span>
              <CopyBtn value={row.vatId} label="USt-IdNr" />
            </div>
          ) : (
            <span className="text-[12px]" style={{ fontFamily: 'var(--font-league-spartan)', color: taxCase(row) === 'EU' ? '#8B1E3F' : '#C0C0BC' }}>
              {taxCase(row) === 'EU' ? '⚠ Keine USt-Id' : '—'}
            </span>
          )}
          {row.taxNumber && <p className="text-[12px] text-[#6B6B6B] font-mono">{row.taxNumber}</p>}
        </div>
      </TD>
      <TD className="text-right">
        <div className="flex items-center justify-end gap-1">
          <span className={`tabular-nums text-[14px] font-semibold ${negComm ? 'text-[#8B1E3F]' : 'text-[#0A0A0A]'}`}
            style={{ fontFamily: 'var(--font-league-spartan)' }}>
            {fmtEurDe(row.commissionNet)}
          </span>
          <CopyBtn value={String(row.commissionNet)} label="Provision netto" />
        </div>
      </TD>
      <TD className="text-right">
        <div className="flex items-center justify-end gap-1">
          <span className="tabular-nums text-[14px] text-[#6B6B6B]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
            {fmtEurDe(row.commissionVat)}
          </span>
          <CopyBtn value={String(row.commissionVat)} label="USt" />
        </div>
      </TD>
      <TD className="text-right">
        <span className={`tabular-nums text-[14px] font-bold ${negComm ? 'text-[#8B1E3F]' : 'text-[#0A0A0A]'}`}
          style={{ fontFamily: 'var(--font-league-spartan)' }}>
          {fmtEurDe(row.commissionGross)}
        </span>
      </TD>
      <TD className="text-right">
        <span className="tabular-nums text-[14px] text-[#6B6B6B]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
          {row.shippingRevenue != null ? fmtEurDe(row.shippingRevenue) : '—'}
        </span>
      </TD>
      <TD className="text-right">
        <div className="flex items-center justify-end gap-1">
          <span className={`tabular-nums text-[14px] font-bold ${!isSepa ? 'text-[#8B1E3F]' : 'text-[#1A5A3C]'}`}
            style={{ fontFamily: 'var(--font-league-spartan)' }}>
            {fmtEurDe(row.payoutAmount)}
          </span>
          <CopyBtn value={String(row.payoutAmount)} label="Auszahlung" />
        </div>
        <p className="text-[12px] text-right mt-0.5 leading-tight"
          style={{ fontFamily: 'var(--font-league-spartan)', color: isSepa ? '#1A5A3C' : '#8B1E3F' }}>
          {isSepa ? 'Überweisen nur im Tab „Auszahlungen“' : 'kein SEPA'}
        </p>
      </TD>
      <TD>
        <p className="text-[13px] text-[#6B6B6B] tabular-nums" style={{ fontFamily: 'var(--font-league-spartan)' }}>
          {row.orderCount} Best.
        </p>
        {row.refundCount > 0 && (
          <p className="text-[12px] text-[#8B1E3F] tabular-nums mt-0.5" style={{ fontFamily: 'var(--font-league-spartan)' }}>
            {row.refundCount} Rückg.
          </p>
        )}
      </TD>
      <TD>
        <button onClick={onMark} disabled={periodOpen}
          title={periodOpen ? 'Erst ab dem 1. des Folgemonats abrechenbar.' : undefined}
          className="h-8 px-3 rounded-lg text-[12px] font-medium text-white whitespace-nowrap transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed"
          style={{ fontFamily: 'var(--font-league-spartan)', letterSpacing: '0.04em', background: '#370E4D' }}
          onMouseEnter={e => { if (!periodOpen) e.currentTarget.style.background = '#4A1566' }}
          onMouseLeave={e => { e.currentTarget.style.background = '#370E4D' }}>
          Abrechnen
        </button>
      </TD>
    </TableRow>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

const NO_ALERTS: PaymentAlert[] = []

export default function Settlements({
  paymentAlerts: loadedAlerts = NO_ALERTS, orders = [],
}: {
  /** null when they could not be loaded. */
  paymentAlerts?: PaymentAlert[] | null
  orders?: ApiOrder[]
} = {}) {
  const paymentAlerts = loadedAlerts ?? NO_ALERTS
  const [period, setPeriod]         = useState(getDefaultPeriod())
  const [view, setView]             = useState<'open' | 'settled' | 'payouts'>('open')
  const [rows, setRows]             = useState<SettlementRow[]>([])
  const [loading, setLoading]       = useState(true)
  const [error, setError]           = useState<string | null>(null)
  const [confirmRow, setConfirmRow]   = useState<SettlementRow | null>(null)
  const [submitting, setSubmitting]   = useState(false)
  const [toast, setToast]             = useState<ToastState | null>(null)
  const [dashboard, setDashboard]     = useState<SettlementDashboard | null>(null)

  // Payout-Workflow (SEPA) — generate → approve → paid, gespeist aus /admin/payouts
  const [payouts, setPayouts]           = useState<AdminPayout[]>([])
  const [brandNames, setBrandNames]     = useState<Record<string, string>>({})
  const [payoutLoading, setPayoutLoading] = useState(false)
  const [payoutsFailed, setPayoutsFailed] = useState(false)
  const [payoutActing, setPayoutActing]   = useState<string | null>(null)
  const [cancelTarget, setCancelTarget] = useState<AdminPayout | null>(null)
  const [cancelError, setCancelError] = useState<string | null>(null)
  const [generating, setGenerating]       = useState(false)
  const [payingId, setPayingId]           = useState<string | null>(null)
  const [payRef, setPayRef]               = useState('')
  // Orders behind open payment alerts that the admin page's order list doesn't include
  const [alertOrders, setAlertOrders]     = useState<ApiOrder[]>([])
  const [guideOpen, setGuideOpen]     = useState(false)
  const periodOpen = isPeriodOpen(period)

  function showToast(msg: string, variant: ToastState['variant']) {
    setToast({ msg, variant }); setTimeout(() => setToast(null), 5000)
  }

  // Remove after the first production deploy (all old browsers are cleaned by then).
  // One-time cleanup of the fake seed data older versions wrote into localStorage
  useEffect(() => {
    try {
      if (localStorage.getItem(LS_VER_KEY) === null) return
      for (const k of [LS_OPEN_KEY, LS_SETTLED_KEY, LS_TREND_KEY, LS_VER_KEY]) localStorage.removeItem(k)
    } catch { /* storage blocked — nothing to clean */ }
  }, [])

  const latestRows = useRef(0)

  async function loadRows(p: string, settled: boolean) {
    const request = ++latestRows.current
    setLoading(true); setError(null)
    if (settled) { setRows(getArchive(p)); setLoading(false); return }
    const loaded = await settlementApi.getSettlements(p).catch(() => null)
    if (request !== latestRows.current) return
    setRows(loaded ?? [])
    if (!loaded) setError('Abrechnungsdaten konnten nicht geladen werden.')
    setLoading(false)
  }

  async function loadPayouts() {
    setPayoutLoading(true)
    try {
      const [list, brands] = await Promise.all([
        adminApi.payouts.getAll(),
        adminApi.brands.getAll().catch(() => []),
      ])
      setPayouts(list)
      setPayoutsFailed(false)
      setBrandNames(Object.fromEntries(brands.map(b => [String(b.id), b.brandName])))
    } catch {
      setPayoutsFailed(true)
      showToast('Auszahlungen konnten nicht geladen werden.', 'error')
    } finally {
      setPayoutLoading(false)
    }
  }

  useEffect(() => {
    // Deliberately re-fetches the active tab's data whenever the tab or period
    // changes; loadPayouts/loadRows set their own loading flags synchronously.
    if (view === 'payouts') {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      loadPayouts()
    } else {
      loadRows(period, view === 'settled')
    }
    // loadPayouts / loadRows close only over stable setters and the same period/view values;
    // this effect deliberately re-fetches only when the tab or period changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, view])

  useEffect(() => {
    if (paymentAlerts.length === 0) return
    paymentAlertsApi.missingOrders(paymentAlerts, orders).then(setAlertOrders).catch(() => {})
  }, [paymentAlerts, orders])

  const alertsForBrand = useMemo(
    () => alertsByBrand(paymentAlerts, [...orders, ...alertOrders]),
    [paymentAlerts, orders, alertOrders],
  )
  // Without its order an alert names no brand, so a payout without a warning may still have one.
  const alertsWithBrand = new Set(Object.values(alertsForBrand).flat())
  const brandsUnknown = !loadedAlerts || paymentAlerts.some(a => !alertsWithBrand.has(a))

  // Load global payout dashboard stats once on mount
  useEffect(() => {
    settlementApi.getDashboard().then(setDashboard).catch(() => { /* non-critical */ })
  }, [])

  const payoutBrandName = (p: AdminPayout) =>
    brandNames[String(p.brandPartnerId)] ?? (p.brandPartnerId != null ? `Brand #${p.brandPartnerId}` : '—')

  async function generatePayouts() {
    setGenerating(true)
    try {
      const created = await adminApi.payouts.generate()
      await loadPayouts()
      settlementApi.getDashboard().then(setDashboard).catch(() => {})
      showToast(created.length > 0 ? `${created.length} Payout${created.length > 1 ? 's' : ''} generiert.` : 'Keine neuen Payouts — kein offenes Guthaben.', created.length > 0 ? 'success' : 'warn')
    } catch {
      showToast('Payout-Generierung fehlgeschlagen.', 'error')
    } finally {
      setGenerating(false)
    }
  }

  async function approvePayout(id: string) {
    setPayoutActing(id)
    try {
      await adminApi.payouts.approve(id)
      setPayouts(prev => prev.map(p => p.id === id ? { ...p, status: 'APPROVED' } : p))
      showToast('Payout genehmigt — jetzt per SEPA überweisen.', 'success')
    } catch {
      showToast('Genehmigen fehlgeschlagen.', 'error')
    } finally { setPayoutActing(null) }
  }

  function openCancelPayout(payout: AdminPayout | null) {
    setCancelTarget(payout)
    setCancelError(null)
  }

  async function cancelPayout(id: string) {
    setPayoutActing(id)
    setCancelError(null)
    try {
      await adminApi.payouts.cancel(id)
      setPayouts(prev => prev.map(p => p.id === id ? { ...p, status: 'CANCELLED' } : p))
      setCancelTarget(null)
      showToast('Payout storniert.', 'warn')
    } catch {
      setCancelError('Stornieren fehlgeschlagen. Bitte die Ansicht neu laden und den Status der Auszahlung prüfen.')
    } finally { setPayoutActing(null) }
  }

  async function markPayoutPaid(id: string) {
    if (!payRef.trim() || payoutActing === id) return
    setPayoutActing(id)
    try {
      await adminApi.payouts.markPaid(id, payRef.trim())
      setPayouts(prev => prev.map(p => p.id === id ? { ...p, status: 'PAID', externalReference: payRef.trim() } : p))
      setPayingId(null); setPayRef('')
      settlementApi.getDashboard().then(setDashboard).catch(() => {})
      showToast('Payout als bezahlt markiert.', 'success')
    } catch {
      showToast('Als bezahlt markieren fehlgeschlagen — Referenz prüfen.', 'error')
    } finally { setPayoutActing(null) }
  }

  async function handleMarkSettled(ref: string) {
    if (!confirmRow) return
    const row = confirmRow
    setSubmitting(true)

    try {
      await settlementApi.markSettled(row.brandId, period, ref.trim() || undefined)
      persistSettled(row, period, ref.trim())
      setRows(prev => prev.filter(r => r.brandId !== row.brandId))
      settlementApi.getDashboard().then(setDashboard).catch(() => {})
      showToast(`${row.brandName} abgerechnet${ref.trim() ? ` · ${ref.trim()}` : ''}.`, 'success')
    } catch (err) {
      if (err instanceof FetchError && err.status === 409) {
        persistSettled(row, period, ref.trim())
        setRows(prev => prev.filter(r => r.brandId !== row.brandId))
        showToast(`${row.brandName} war bereits abgerechnet.`, 'warn')
      } else if (err instanceof FetchError && err.status === 422) {
        showToast('Periode noch nicht abgeschlossen.', 'warn')
      } else {
        // Real data + real error: keep the row, surface the failure
        showToast(`Abrechnen von ${row.brandName} fehlgeschlagen — bitte erneut versuchen.`, 'error')
      }
    } finally {
      setSubmitting(false); setConfirmRow(null)
    }
  }

  const {
    sepaRows, noSepaRows, sepaTotal, commissionNetTotal, commissionGrossTotal, rcRows, nonEuCount,
    shippingTotal, payoutGrandTotal, productPayoutTotal, warenumsatzTotal, shippingByBrand,
  } = useMemo(() => {
    const sepa   = rows.filter(r => r.payoutAmount > 0)
    const noSepa = rows.filter(r => r.payoutAmount <= 0)
    const rc     = rows.filter(r => taxCase(r) === 'EU' && !r.isCreditNote)

    const commissionNet   = rows.reduce((s, r) => s + r.commissionNet,   0)
    const commissionGross = rows.reduce((s, r) => s + r.commissionGross, 0)

    // Platform-wide "Versand an Brands" — sums the existing per-brand shippingRevenue figure
    // (already computed backend-side from SHIPPING_REVENUE ledger entries for the selected
    // period/view). This aggregates the same `rows` the per-brand table and its own Versand
    // column already render from — no shipping amount is calculated here, only summed.
    const shipping = rows.reduce((s, r) => s + (r.shippingRevenue ?? 0), 0)
    // payoutAmount already folds shipping money in (see backend LedgerRepository), so
    // subtracting the shipping figure isolates the product-only payout — separating an
    // already-known amount back out of an already-known total, not a second shipping calc.
    const payoutAll      = rows.reduce((s, r) => s + r.payoutAmount, 0)
    const productPayout  = payoutAll - shipping
    const warenumsatz    = commissionGross + productPayout

    const byBrand = rows
      .filter(r => (r.shippingRevenue ?? 0) > 0)
      .map(r => ({ brandId: r.brandId, brandName: r.brandName, amount: r.shippingRevenue ?? 0 }))
      .sort((a, b) => b.amount - a.amount)

    return {
      sepaRows: sepa,
      noSepaRows: noSepa,
      rcRows: rc,
      nonEuCount: rows.filter(r => taxCase(r) === 'NON_EU').length,
      sepaTotal:            sepa.reduce((s, r) => s + r.payoutAmount, 0),
      commissionNetTotal:   commissionNet,
      commissionGrossTotal: commissionGross,
      shippingTotal:        shipping,
      payoutGrandTotal:     payoutAll,
      productPayoutTotal:   productPayout,
      warenumsatzTotal:     warenumsatz,
      shippingByBrand:      byBrand,
    }
  }, [rows])

  const monthKnown = !loading && !error
  const monthFigure = (value: string | number) => error ? NOT_AVAILABLE : loading ? '…' : value
  const paidTotal = (
    <KPICell
      label="Ausgezahlt gesamt"
      value={dashboard ? fmtEurDe(dashboard.totalPaid) : '—'}
      sub={dashboard ? `Ausstehend: ${fmtEurDe(dashboard.totalPending)}` : undefined}
    />
  )

  return (
    <div className="space-y-5">
      <PageHeader
       
        title="Monatliche"
        italicTitle="Abrechnung."
        sub="Provision und Auszahlungen je Brand — prüfen, in lexoffice erstellen, als abgerechnet markieren."
      />

      {toast && <Toast toast={toast} onDismiss={() => setToast(null)} />}

      {/* KPI strip */}
      {view !== 'open' ? <div className="border border-[#E8E8E8]">{paidTotal}</div> : (
        <KPIGrid>
          <KPICell
            label="Anteil der Marken"
            value={monthFigure(fmtEurDe(sepaTotal))}
            sub={monthKnown ? `${sepaRows.length} Brand${sepaRows.length !== 1 ? 's' : ''} · ${fmtPeriodLabel(period)}` : undefined}
            delta={monthKnown && sepaRows.length > 0 ? `+${sepaRows.length}` : '—'}
          />
          <KPICell
            label="Σ Provision brutto"
            value={monthFigure(fmtEurDe(commissionGrossTotal))}
            sub={monthKnown ? `Netto: ${fmtEurDe(commissionNetTotal)}` : undefined}
          />
          {paidTotal}
          <KPICell
            label="Brands diesen Monat"
            value={monthFigure(rows.length)}
            sub={monthKnown ? `${noSepaRows.length > 0 ? `${noSepaRows.length} Korrektur${noSepaRows.length > 1 ? 'en' : ''}` : 'alle positiv'}` : undefined}
            accent
          />
        </KPIGrid>
      )}

      {/* EU reverse charge: what goes into the ZM */}
      {view === 'open' && !loading && rcRows.length > 0 && (
        <div className="rounded-xl border px-5 py-4 text-[12px] leading-relaxed"
          style={{ fontFamily: 'var(--font-league-spartan)', background: 'rgba(122,92,30,0.04)', borderColor: 'rgba(122,92,30,0.25)', color: '#5C4515' }}>
          <p className="font-semibold uppercase tracking-[0.06em] text-[12px] mb-1.5">Reverse Charge — EU-Brands (§ 3a Abs. 2 UStG)</p>
          <p>Ohne USt in Rechnung stellen und die Netto-Umsätze in die Zusammenfassende Meldung (§ 18a UStG) aufnehmen.</p>
          <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1">
            {rcRows.map(r => (
              <span key={r.brandId}>
                <strong>{r.brandName}</strong> · Netto {fmtEurDe(r.commissionNet)} ·{' '}
                {r.vatId ? <span className="font-mono text-[12px]">{r.vatId}</span> : <span className="text-[#8B1E3F]">⚠ keine USt-IdNr</span>}
              </span>
            ))}
          </div>
        </div>
      )}
      {view === 'open' && !loading && nonEuCount > 0 && (
        <p className="text-[12px] text-[#370E4D]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
          Drittland-Brands ({nonEuCount}): Provision ohne deutsche USt, nicht in die ZM.
        </p>
      )}

      {/* Workflow guide */}
      <div className="rounded-xl border border-[#E8E8E8] overflow-hidden">
        <button onClick={() => setGuideOpen(o => !o)}
          className="w-full flex items-center justify-between px-5 py-3.5 text-left transition-colors duration-150"
          style={{ background: guideOpen ? '#F5F5F0' : '#FAFAF8' }}
          onMouseEnter={e => { e.currentTarget.style.background = '#F5F5F0' }}
          onMouseLeave={e => { e.currentTarget.style.background = guideOpen ? '#F5F5F0' : '#FAFAF8' }}>
          <p className="text-[12px] font-medium uppercase tracking-[0.06em] text-[#6B6B6B]"
            style={{ fontFamily: 'var(--font-league-spartan)' }}>
            Workflow · Manueller Abrechnungsablauf
          </p>
          {guideOpen ? <ChevronUp className="w-4 h-4 text-[#6B6B6B]" /> : <ChevronDown className="w-4 h-4 text-[#6B6B6B]" />}
        </button>
        {guideOpen && (
          <div className="px-5 py-4 bg-white border-t border-[#F0F0EB] space-y-3">
            {([
              { n: '1', t: 'Zahlen prüfen. Badge zeigt Belegtyp: Inland (inkl. 19 % USt), Reverse Charge (EU, netto), Drittland oder Rechnungskorrektur.' },
              { n: '2', t: 'Beleg in lexoffice erstellen. Werte per Copy-Button übernehmen — verhindert Tippfehler.' },
              { n: '3', t: 'EU-Brands: Netto-Umsatz als nicht steuerbare sonstige Leistung in USt-Voranmeldung und ZM (§ 18a UStG) eintragen. Drittland-Brands gehören nicht in die ZM.' },
              { n: '4', t: 'Im Tab „Auszahlungen" Payouts generieren, genehmigen und nach der SEPA-Überweisung mit Referenz als bezahlt markieren.' },
              { n: '5', t: 'Hier „Als abgerechnet markieren" mit der Rechnungsnummer aus lexoffice.' },
            ] as { n: string; t: string }[]).map(({ n, t }) => (
              <div key={n} className="flex gap-3">
                <span className="w-5 h-5 rounded-full text-white text-[12px] font-bold flex items-center justify-center shrink-0 mt-0.5"
                  style={{ background: '#370E4D', fontFamily: 'var(--font-league-spartan)' }}>{n}</span>
                <p className="text-[13px] text-[#2D2D2D] leading-relaxed" style={{ fontFamily: 'var(--font-league-spartan)' }}>{t}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Tabs + period */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="inline-flex rounded-lg border border-[#E8E8E8] overflow-hidden">
          {([
            { id: 'open',    label: 'Offen',        icon: null },
            { id: 'settled', label: 'Abgerechnet',  icon: <History className="w-3 h-3" /> },
            { id: 'payouts', label: 'Auszahlungen', icon: <Banknote className="w-3 h-3" /> },
          ] as { id: 'open' | 'settled' | 'payouts'; label: string; icon: React.ReactNode }[]).map(tab => (
            <button key={tab.id} onClick={() => { if (tab.id !== view) { setView(tab.id); setRows([]) } }}
              className="inline-flex items-center gap-1.5 h-9 px-4 text-[12px] font-medium transition-all duration-150"
              style={{
                fontFamily: 'var(--font-league-spartan)', letterSpacing: '0.06em',
                background: view === tab.id ? '#370E4D' : '#fff',
                color:      view === tab.id ? '#fff'    : '#6B6B6B',
              }}>
              {tab.icon}{tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {view !== 'payouts' && periodOpen && (
            <div className="flex items-center gap-2 text-[12px] text-[#7A5C1E] bg-[#7A5C1E]/8 border border-[#7A5C1E]/25 rounded-lg px-3 py-2"
              style={{ fontFamily: 'var(--font-league-spartan)' }}>
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              Periode noch nicht abgeschlossen — Markieren gesperrt.
            </div>
          )}
          {view !== 'payouts' && (
            <div>
              <label className="block text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] font-medium mb-1"
                style={{ fontFamily: 'var(--font-league-spartan)' }}>
                Periode
              </label>
              <input type="month" value={period} max={getCurrentPeriod()}
                onChange={e => { if (e.target.value) setPeriod(e.target.value) }}
                className="h-9 px-3 text-[14px] border border-[#E8E8E8] bg-white rounded-lg focus:outline-none focus:border-[#370E4D]/40 transition-all duration-200"
                style={{ fontFamily: 'var(--font-league-spartan)' }} />
            </div>
          )}
          {view === 'payouts' && (
            <button
              onClick={generatePayouts}
              disabled={generating || payoutLoading}
              title="Offene Brand-Guthaben in Payouts umwandeln"
              className="h-9 inline-flex items-center gap-2 px-4 rounded-lg text-[12px] font-medium border border-[#370E4D]/30 text-[#370E4D] bg-white hover:bg-[#370E4D] hover:text-white transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed"
              style={{ fontFamily: 'var(--font-league-spartan)', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
              <Zap className="w-3.5 h-3.5" />
              {generating ? 'Generiert…' : 'Payouts generieren'}
            </button>
          )}
          {(view === 'open' || view === 'payouts') && (
            <button
              onClick={() => view === 'payouts' ? loadPayouts() : loadRows(period, false)}
              disabled={view === 'payouts' ? payoutLoading : loading}
              title="Ansicht neu laden"
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-[#6B6B6B] border border-[#E8E8E8] bg-white hover:border-[#370E4D]/40 hover:text-[#370E4D] transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed">
              <RefreshCw className={`w-3.5 h-3.5 ${(view === 'payouts' ? payoutLoading : loading) ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>
      </div>

      {/* Summary cards — open view */}
      {view === 'open' && !loading && rows.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="rounded-xl border px-4 py-3.5" style={{ background: 'rgba(26,90,60,0.06)', borderColor: 'rgba(26,90,60,0.2)' }}>
            <p className="text-[12px] uppercase tracking-[0.06em] mb-1 text-[#1A5A3C]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
              Anteil der Marken · {sepaRows.length} Brand{sepaRows.length !== 1 ? 's' : ''}
            </p>
            <p className="text-[18px] font-bold tabular-nums leading-none text-[#1A5A3C]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
              {fmtEurDe(sepaTotal)}
            </p>
            <p className="text-[12px] text-[#1A5A3C]/60 mt-1" style={{ fontFamily: 'var(--font-league-spartan)' }}>
              Überweisen nur im Tab „Auszahlungen“
            </p>
          </div>
          <div className="rounded-xl border border-[#E8E8E8] bg-white px-4 py-3.5">
            <p className="text-[12px] uppercase tracking-[0.06em] mb-1 text-[#6B6B6B]" style={{ fontFamily: 'var(--font-league-spartan)' }}>Σ Provision netto</p>
            <p className="text-[18px] font-semibold tabular-nums leading-none" style={{ fontFamily: 'var(--font-league-spartan)', color: commissionNetTotal < 0 ? '#8B1E3F' : '#0A0A0A' }}>
              {fmtEurDe(commissionNetTotal)}
            </p>
          </div>
          <div className="rounded-xl border px-4 py-3.5" style={{ background: '#370E4D', borderColor: '#370E4D' }}>
            <p className="text-[12px] uppercase tracking-[0.06em] mb-1" style={{ fontFamily: 'var(--font-league-spartan)', color: 'rgba(255,255,255,0.45)' }}>Σ Provision brutto</p>
            <p className="text-[18px] font-bold tabular-nums leading-none text-white" style={{ fontFamily: 'var(--font-league-spartan)' }}>
              {fmtEurDe(commissionGrossTotal)}
            </p>
          </div>
        </div>
      )}

      {/* Platform-wide shipping overview — Versand an Brands, kept fully separate from
          commission/USt above. Reuses the same period+view `rows` the per-brand table and its
          own Versand column already render from; no separate shipping calculation happens here,
          only aggregation of the already-computed per-brand shippingRevenue figure. */}
      {(view === 'open' || view === 'settled') && !loading && rows.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <SectionCard title="Abrechnung · Gesamt">
            <div className="px-5 py-4 space-y-2">
              <SumRow label="Warenumsatz" value={warenumsatzTotal} />
              <SumRow label="Provision" value={-commissionNetTotal} />
              <SumRow label="USt. auf Provision" value={-(commissionGrossTotal - commissionNetTotal)} />
              <div className="border-t border-[#EBEBEB] my-2" />
              <SumRow label="Auszahlung Warenumsatz" value={productPayoutTotal} bold />
              <div className="h-2" />
              <SumRow label="Versand an Brands" value={shippingTotal} muted />
              <div className="border-t border-[#EBEBEB] my-2" />
              <SumRow label="Gesamtauszahlung an Brands" value={payoutGrandTotal} bold accent />
            </div>
          </SectionCard>

          <SectionCard title="Versand an Brands" count={shippingByBrand.length}>
            {shippingByBrand.length === 0 ? (
              <EmptyState message="Kein Versand für diesen Zeitraum." />
            ) : (
              <div className="px-5 py-4">
                {shippingByBrand.map(b => (
                  <div key={b.brandId} className="flex items-center justify-between py-1.5">
                    <span className="text-[13px] text-[#2D2D2D]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                      {b.brandName}
                    </span>
                    <span className="text-[14px] font-medium tabular-nums text-[#0A0A0A]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                      {fmtEurDe(b.amount)}
                    </span>
                  </div>
                ))}
                <div className="border-t border-[#EBEBEB] mt-2 pt-2 flex items-center justify-between">
                  <span className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] font-medium" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                    Gesamt
                  </span>
                  <span className="text-[14px] font-bold tabular-nums" style={{ fontFamily: 'var(--font-league-spartan)', color: '#370E4D' }}>
                    {fmtEurDe(shippingTotal)}
                  </span>
                </div>
              </div>
            )}
          </SectionCard>
        </div>
      )}

      {/* Payouts view — SEPA-Workflow: generieren → genehmigen → als bezahlt markieren */}
      {view === 'payouts' && (() => {
        if (payoutsFailed) {
          return <SectionCard title="Payouts"><EmptyState message="Auszahlungen konnten nicht geladen werden." /></SectionCard>
        }
        const pending  = payouts.filter(p => p.status === 'PENDING')
        const approved = payouts.filter(p => p.status === 'APPROVED')
        const paid     = payouts.filter(p => p.status === 'PAID')
        const sum = (list: AdminPayout[]) => list.reduce((s, p) => s + p.amount, 0)
        return (
          <>
            {paymentAlerts.length > 0 && (
              <div className="rounded-xl border px-4 py-3.5 space-y-2.5"
                style={{ fontFamily: 'var(--font-league-spartan)', background: 'rgba(139,30,63,0.05)', borderColor: 'rgba(139,30,63,0.25)' }}>
                <p className="flex items-center gap-2 text-[13px] font-semibold text-[#8B1E3F]">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  {paymentAlerts.length} offene Zahlungswarnung{paymentAlerts.length > 1 ? 'en' : ''} — vor dem Genehmigen prüfen
                </p>
                <p className="text-[12px] text-[#2D2D2D]">
                  Die Auszahlung wird nicht automatisch gesperrt.
                </p>
                <ul className="space-y-1.5">
                  {paymentAlerts.map(a => (
                    <li key={a.id} className="flex items-center gap-3 flex-wrap text-[12px] text-[#2D2D2D]">
                      <AlertTypeBadge type={a.type} />
                      <span className="font-mono">{a.orderNumber}</span>
                      <span className="font-semibold tabular-nums">{fmtEurDe(a.amount)}</span>
                      <span className="text-[#6B6B6B]">{fmtDetectedAt(a.detectedAt)}</span>
                      <span className="basis-full">{alertBookingText(a) ?? paymentAlertCopy(a.type).text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
              <div className="rounded-xl border px-4 py-3.5" style={{ background: 'rgba(122,92,30,0.04)', borderColor: 'rgba(122,92,30,0.2)' }}>
                <p className="text-[12px] uppercase tracking-[0.06em] mb-1" style={{ fontFamily: 'var(--font-league-spartan)', color: '#7A5C1E' }}>
                  Ausstehend · {pending.length}
                </p>
                <p className="text-[18px] font-bold tabular-nums leading-none" style={{ fontFamily: 'var(--font-league-spartan)', color: '#7A5C1E' }}>
                  {fmtEurDe(sum(pending))}
                </p>
                <p className="text-[12px] mt-1" style={{ fontFamily: 'var(--font-league-spartan)', color: '#9B7B3A' }}>warten auf Genehmigung</p>
              </div>
              <div className="rounded-xl border px-4 py-3.5" style={{ background: 'rgba(26,90,60,0.06)', borderColor: 'rgba(26,90,60,0.2)' }}>
                <p className="text-[12px] uppercase tracking-[0.06em] mb-1 text-[#1A5A3C]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                  Genehmigt · {approved.length}
                </p>
                <p className="text-[18px] font-bold tabular-nums leading-none text-[#1A5A3C]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                  {fmtEurDe(sum(approved))}
                </p>
                <p className="text-[12px] text-[#1A5A3C]/60 mt-1" style={{ fontFamily: 'var(--font-league-spartan)' }}>jetzt per SEPA überweisen</p>
              </div>
              <div className="rounded-xl border px-4 py-3.5" style={{ background: '#370E4D', borderColor: '#370E4D' }}>
                <p className="text-[12px] uppercase tracking-[0.06em] mb-1" style={{ fontFamily: 'var(--font-league-spartan)', color: 'rgba(255,255,255,0.45)' }}>
                  Bezahlt · {paid.length}
                </p>
                <p className="text-[18px] font-bold tabular-nums leading-none text-white" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                  {fmtEurDe(sum(paid))}
                </p>
              </div>
            </div>

            <SectionCard title="Payouts" count={payouts.length}>
              {payoutLoading ? <Loader /> : payouts.length === 0 ? (
                <EmptyState message={'Keine Payouts vorhanden — über „Payouts generieren" werden offene Brand-Guthaben in Auszahlungen umgewandelt.'} />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr>
                        <TH>Brand</TH>
                        <TH>Typ</TH>
                        <TH right>Betrag</TH>
                        <TH>IBAN / Kontoinhaber</TH>
                        <TH>Status</TH>
                        <TH>Erstellt</TH>
                        <TH>Referenz</TH>
                        <TH>Aktion</TH>
                      </tr>
                    </thead>
                    <tbody>
                      {payouts.map(p => {
                        const brandAlerts = p.brandPartnerId != null ? alertsForBrand[String(p.brandPartnerId)] ?? [] : []
                        return (
                        <React.Fragment key={p.id}>
                          <TableRow>
                            <TD className="font-medium text-[#0A0A0A]">{payoutBrandName(p)}</TD>
                            <TD><PayoutTypeBadge type={p.type} /></TD>
                            <TD className="text-right font-semibold tabular-nums">{fmtEurDe(p.amount)}</TD>
                            <TD>
                              {p.iban ? (
                                <div style={{ fontFamily: 'var(--font-league-spartan)' }}>
                                  <span className="font-mono text-[12px] text-[#2D2D2D]">{p.iban}</span>
                                  {p.bankAccountHolder && <p className="text-[12px] text-[#6B6B6B] mt-0.5">{p.bankAccountHolder}</p>}
                                </div>
                              ) : <span className="text-[12px] text-[#8B1E3F]">⚠ kein Auszahlungsprofil</span>}
                            </TD>
                            <TD><StatusBadge status={p.status} /></TD>
                            <TD className="text-[#6B6B6B]">{fmt(p.createdAt)}</TD>
                            <TD className="font-mono text-[12px] text-[#6B6B6B]">{p.externalReference ?? '—'}</TD>
                            <TD>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {p.status === 'PENDING' && brandsUnknown && brandAlerts.length === 0 && (
                                  <span
                                    title={loadedAlerts ? 'Zu einer Zahlungswarnung fehlt die Marke. Vor dem Genehmigen die Warnungen oben prüfen.' : ALERTS_NOT_LOADED}
                                    className="inline-flex items-center gap-1 h-7 px-2 rounded-lg text-[12px] font-medium text-[#8B1E3F]"
                                    style={{ fontFamily: 'var(--font-league-spartan)', background: 'rgba(139,30,63,0.08)' }}>
                                    <AlertTriangle className="w-3 h-3" />
                                    Warnungen unbekannt
                                  </span>
                                )}
                                {p.status === 'PENDING' && brandAlerts.length > 0 && (
                                  <span
                                    title={brandAlerts.map(a => `${paymentAlertCopy(a.type).label} · ${a.orderNumber} · ${fmtEurDe(a.amount)}`).join(' | ')}
                                    className="inline-flex items-center gap-1 h-7 px-2 rounded-lg text-[12px] font-medium text-[#8B1E3F]"
                                    style={{ fontFamily: 'var(--font-league-spartan)', background: 'rgba(139,30,63,0.08)' }}>
                                    <AlertTriangle className="w-3 h-3" />
                                    {brandAlerts.length} Warnung{brandAlerts.length > 1 ? 'en' : ''}
                                  </span>
                                )}
                                {p.status === 'PENDING' && (
                                  <button
                                    onClick={() => approvePayout(p.id)}
                                    disabled={payoutActing === p.id}
                                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[12px] font-medium border border-[#1A5A3C]/25 text-[#1A5A3C] hover:bg-[#1A5A3C] hover:text-white hover:border-[#1A5A3C] transition-all duration-200 disabled:opacity-40"
                                    style={{ fontFamily: 'var(--font-league-spartan)' }}>
                                    <CheckCircle className="w-3 h-3" /> Genehmigen
                                  </button>
                                )}
                                {p.status === 'APPROVED' && payingId !== p.id && (
                                  <button
                                    onClick={() => { setPayingId(p.id); setPayRef('') }}
                                    disabled={payoutActing === p.id}
                                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[12px] font-medium border border-[#370E4D]/30 text-[#370E4D] hover:bg-[#370E4D] hover:text-white transition-all duration-200 disabled:opacity-40"
                                    style={{ fontFamily: 'var(--font-league-spartan)' }}>
                                    Als bezahlt markieren
                                  </button>
                                )}
                                {(p.status === 'PENDING' || p.status === 'APPROVED') && (
                                  <button
                                    onClick={() => openCancelPayout(p)}
                                    disabled={payoutActing === p.id}
                                    title="Payout stornieren"
                                    aria-label={`Auszahlung an ${payoutBrandName(p)} über ${fmtEurDe(p.amount)} stornieren`}
                                    className="inline-flex items-center h-7 px-2 rounded-lg text-[12px] border border-[#8B1E3F]/25 text-[#8B1E3F] hover:bg-[#8B1E3F] hover:text-white hover:border-[#8B1E3F] transition-all duration-200 disabled:opacity-40">
                                    <XCircle className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </TD>
                          </TableRow>
                          {payingId === p.id && (
                            <tr className="border-b border-[#F0F0EB]" style={{ background: '#F8F8F5' }}>
                              <td colSpan={8} className="px-5 py-3">
                                <div className="flex items-center gap-2">
                                  <input
                                    autoFocus
                                    value={payRef}
                                    onChange={e => setPayRef(e.target.value)}
                                    onKeyDown={e => e.key === 'Enter' && markPayoutPaid(p.id)}
                                    placeholder="SEPA-Transaktionsreferenz (Pflicht)…"
                                    className="text-[12px] border border-[#370E4D]/30 bg-white rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-[#370E4D]/40 w-72 transition-all duration-200"
                                    style={{ fontFamily: 'var(--font-league-spartan)' }}
                                  />
                                  <button
                                    onClick={() => markPayoutPaid(p.id)}
                                    disabled={payoutActing === p.id || !payRef.trim()}
                                    className="inline-flex items-center h-7 px-3 rounded-lg text-[12px] font-medium text-white transition-all duration-200 disabled:opacity-40"
                                    style={{ fontFamily: 'var(--font-league-spartan)', background: '#370E4D' }}>
                                    Bestätigen
                                  </button>
                                  <button
                                    onClick={() => { setPayingId(null); setPayRef('') }}
                                    className="inline-flex items-center h-7 px-2.5 rounded-lg text-[12px] font-medium text-[#6B6B6B] hover:text-[#0A0A0A] transition-all duration-200"
                                    style={{ fontFamily: 'var(--font-league-spartan)' }}>
                                    Abbrechen
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </SectionCard>
          </>
        )
      })()}

      {/* Settled view */}
      {view === 'settled' && (
        <SectionCard title="Abgerechnete Rechnungen" count={rows.length}>
          <p className="px-5 pt-3 text-[12px] text-[#6B6B6B]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
            Nur in diesem Browser gespeichert. Maßgeblich ist lexoffice.
          </p>
          {loading ? <Loader /> : rows.length === 0 ? (
            <EmptyState message="Keine abgerechneten Einträge für diesen Monat gefunden." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr>
                    <TH>Brand</TH>
                    <TH>Typ</TH>
                    <TH right>Provision netto</TH>
                    <TH right>USt</TH>
                    <TH right>Provision brutto</TH>
                    <TH right>Versand</TH>
                    <TH right>Auszahlung</TH>
                    <TH>Abgerechnet am</TH>
                    <TH>Referenz</TH>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(row => <HistoryTableRow key={row.brandId} row={row} />)}
                </tbody>
              </table>
              <div className="flex justify-end gap-8 px-5 py-3 border-t border-[#F0F0EB] bg-[#FAFAF8]">
                <div className="text-right">
                  <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] mb-1" style={{ fontFamily: 'var(--font-league-spartan)' }}>Σ Anteil der Marken</p>
                  <p className="text-[15px] font-semibold tabular-nums text-[#1A5A3C]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                    {fmtEurDe(rows.filter(r => r.payoutAmount > 0).reduce((s, r) => s + r.payoutAmount, 0))}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] mb-1" style={{ fontFamily: 'var(--font-league-spartan)' }}>Σ Provision brutto</p>
                  <p className="text-[15px] font-bold tabular-nums text-[#370E4D]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                    {fmtEurDe(rows.reduce((s, r) => s + r.commissionGross, 0))}
                  </p>
                </div>
              </div>
            </div>
          )}
        </SectionCard>
      )}

      {/* Open settlements table */}
      {view === 'open' && (
        <SectionCard title="Offene Abrechnungen" count={monthKnown ? rows.length : undefined}>
          {loading ? <Loader /> : error ? (
            <div className="py-12 text-center">
              <p className="text-[13px] text-[#8B1E3F]" style={{ fontFamily: 'var(--font-league-spartan)' }}>{error}</p>
              <button onClick={() => loadRows(period, false)}
                className="mt-3 text-[12px] text-[#370E4D] underline" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                Erneut versuchen
              </button>
            </div>
          ) : rows.length === 0 ? (
            <EmptyState message="Für diesen Monat ist alles abgerechnet — oder keine Aktivität." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr>
                    <TH>Brand</TH>
                    <TH>Typ &amp; Hinweise</TH>
                    <TH>USt-ID / Steuernr.</TH>
                    <TH right>Provision netto</TH>
                    <TH right>USt</TH>
                    <TH right>Provision brutto</TH>
                    <TH right>Versand</TH>
                    <TH right>Auszahlung</TH>
                    <TH>Orders</TH>
                    <TH>Aktion</TH>
                  </tr>
                </thead>
                <tbody>
                  {sepaRows.length > 0 && (
                    <tr>
                      <td colSpan={10} style={{ background: 'rgba(26,90,60,0.06)', borderTop: '2px solid rgba(26,90,60,0.15)', borderBottom: '1px solid rgba(26,90,60,0.12)', padding: '8px 20px' }}>
                        <div className="flex items-center gap-3">
                          <span className="inline-flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.06em] text-[#1A5A3C]"
                            style={{ fontFamily: 'var(--font-league-spartan)' }}>
                            <Check className="w-3 h-3" /> Positiver Anteil
                          </span>
                          <span className="text-[12px] text-[#1A5A3C]/60" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                            {sepaRows.length} Brand{sepaRows.length !== 1 ? 's' : ''} · {fmtEurDe(sepaTotal)}
                          </span>
                        </div>
                      </td>
                    </tr>
                  )}
                  {sepaRows.map(row => (
                    <SettlementTableRow key={row.brandId} row={row} periodOpen={periodOpen} onMark={() => setConfirmRow(row)} isSepa />
                  ))}

                  {noSepaRows.length > 0 && (
                    <tr>
                      <td colSpan={10} style={{ background: 'rgba(139,30,63,0.04)', borderTop: '2px solid rgba(139,30,63,0.12)', borderBottom: '1px solid rgba(139,30,63,0.08)', padding: '8px 20px' }}>
                        <div className="flex items-center gap-3">
                          <span className="inline-flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.06em] text-[#8B1E3F]"
                            style={{ fontFamily: 'var(--font-league-spartan)' }}>
                            <X className="w-3 h-3" /> Kein SEPA-Ausgang
                          </span>
                          <span className="text-[12px] text-[#8B1E3F]/60" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                            {noSepaRows.length} Brand{noSepaRows.length !== 1 ? 's' : ''} · outstandingDebt
                          </span>
                        </div>
                      </td>
                    </tr>
                  )}
                  {noSepaRows.map(row => (
                    <SettlementTableRow key={row.brandId} row={row} periodOpen={periodOpen} onMark={() => setConfirmRow(row)} isSepa={false} />
                  ))}
                </tbody>
              </table>

              {/* Table footer totals */}
              <div className="flex justify-end gap-8 px-5 py-3 border-t border-[#F0F0EB] bg-[#FAFAF8]">
                <div className="text-right">
                  <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] mb-1" style={{ fontFamily: 'var(--font-league-spartan)' }}>Σ Anteil der Marken</p>
                  <p className="text-[15px] font-semibold tabular-nums text-[#1A5A3C]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                    {fmtEurDe(sepaTotal)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] mb-1" style={{ fontFamily: 'var(--font-league-spartan)' }}>Σ Provision brutto</p>
                  <p className="text-[15px] font-bold tabular-nums text-[#370E4D]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                    {fmtEurDe(commissionGrossTotal)}
                  </p>
                </div>
              </div>
            </div>
          )}
        </SectionCard>
      )}

      {confirmRow && (
        <ConfirmDialog row={confirmRow} period={period}
          onConfirm={handleMarkSettled} onCancel={() => setConfirmRow(null)} submitting={submitting} />
      )}

      {cancelTarget && (
        <ActionDialog
          eyebrow="Auszahlung stornieren"
          orderLabel={`${payoutBrandName(cancelTarget)} · ${fmtEurDe(cancelTarget.amount)}`}
          warning={cancelTarget.status === 'APPROVED'
            ? 'Schon überwiesen? Dann nicht stornieren, sondern als bezahlt markieren. Sonst wird der Betrag später noch einmal ausgezahlt.'
            : undefined}
          error={cancelError}
          submitLabel="Stornieren"
          busyLabel="Wird storniert…"
          submitting={payoutActing === cancelTarget.id}
          submitColor="#8B1E3F"
          onSubmit={() => cancelPayout(cancelTarget.id)}
          onClose={() => openCancelPayout(null)}
        >
          <p className="text-[13px] text-[#2D2D2D]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
            Der Betrag bleibt im Guthaben der Marke und kann später neu ausgezahlt werden.
          </p>
        </ActionDialog>
      )}
    </div>
  )
}
