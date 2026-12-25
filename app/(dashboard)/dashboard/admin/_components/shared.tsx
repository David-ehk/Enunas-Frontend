'use client'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { type ReactNode } from 'react'
import { X } from 'lucide-react'
import { isItemActive, canReconcileItem } from '@/lib/orderItemCancellation'
import type { ApiOrderItem } from '@/types/api'

// `StatusBadge` below is the only renderer for platform-wide status — the equivalent
// {label, badge-class} shaped map that used to sit here was never imported anywhere; deleted
// rather than kept "in sync" with this one.
const STATUS_DOT: Record<string, { color: string; label: string }> = {
  APPROVED:          { color: '#1A5A3C', label: 'Genehmigt' },
  VERIFIED:          { color: '#0284C7', label: 'Verifiziert' },
  ACTIVE:            { color: '#1A5A3C', label: 'Aktiv' },
  PENDING:           { color: '#7A5C1E', label: 'Ausstehend' },
  PENDING_REVIEW:    { color: '#7A5C1E', label: 'In Prüfung' },
  REJECTED:          { color: '#8B1E3F', label: 'Abgelehnt' },
  SUSPENDED:         { color: '#8B1E3F', label: 'Gesperrt' },
  DEACTIVATED:       { color: '#9B9B9B', label: 'Deaktiviert' },
  INACTIVE:          { color: '#9B9B9B', label: 'Deaktiviert' },
  ARCHIVED:          { color: '#9B9B9B', label: 'Von Marke archiviert' },
  HIDDEN:            { color: '#9B9B9B', label: 'Versteckt' },
  FLAGGED:           { color: '#C05C1E', label: 'Markiert' },
  PAID:              { color: '#1A5A3C', label: 'Bezahlt' },
  PROCESSING:        { color: '#7A5C1E', label: 'In Bearbeitung' },
  SHIPPED:           { color: '#370E4D', label: 'Versandt' },
  PARTIALLY_SHIPPED: { color: '#370E4D', label: 'Teilweise versandt' },
  DELIVERED:         { color: '#1A5A3C', label: 'Geliefert' },
  CANCELLED:         { color: '#8B1E3F', label: 'Storniert' },
  REFUNDED:          { color: '#9B9B9B', label: 'Erstattet' },
  SHIPPING_PROBLEM:  { color: '#C05C1E', label: 'Versandproblem' },
  AWAITING_ADMIN:    { color: '#C05C1E', label: 'Auf Admin wartend' },
  MANUAL_REVIEW:     { color: '#C05C1E', label: 'Manuelle Überpr.' },
  RETURN_REQUESTED:  { color: '#C05C1E', label: 'Rückgabe bean.' },
  RETURN_APPROVED:   { color: '#0284C7', label: 'Rückgabe gen.' },
  RETURN_RECEIVED:   { color: '#0284C7', label: 'Rückgabe erh.' },
  FAILED:            { color: '#8B1E3F', label: 'Fehlgeschlagen' },
  LOW:               { color: '#C05C1E', label: 'Niedrig' },
  MEDIUM:            { color: '#7A5C1E', label: 'Mittel' },
  HIGH:              { color: '#8B1E3F', label: 'Hoch' },
}

export function statusLabel(status: string) { return STATUS_DOT[status]?.label ?? status }

export function StatusBadge({ status }: { status: string }) {
  const entry = STATUS_DOT[status] ?? { color: '#9B9B9B', label: status }
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className="inline-block w-1.5 h-1.5 rounded-full shrink-0" style={{ background: entry.color }} />
      <span
        className="text-[13px] text-[#2D2D2D]"
        style={{ fontFamily: 'var(--font-league-spartan)' }}
      >
        {entry.label}
      </span>
    </span>
  )
}

// Shared shell for the dashboard's small centred action dialogs (whole-order cancel, per-item
// cancel, ship confirmation, reconcile, …). Owns the backdrop, header, optional warning banner,
// error line and submit/cancel footer; callers supply only their form body and the submit action.
export function ActionDialog({
  eyebrow, orderLabel, warning, error, submitLabel, busyLabel, submitting, submitDisabled, submitColor, onSubmit, onClose, children,
}: {
  eyebrow: string
  orderLabel: string
  warning?: ReactNode
  error?: string | null
  submitLabel: string
  busyLabel: string
  /** The dialog cannot be closed meanwhile, so this has to become false again after an error. */
  submitting: boolean
  /** There is nothing to submit yet. The dialog can still be closed. */
  submitDisabled?: boolean
  submitColor: string
  onSubmit: () => void
  onClose: () => void
  children: ReactNode
}) {
  const close = submitting ? () => {} : onClose
  const BTN_PRIMARY = 'flex items-center gap-2 h-9 px-5 rounded-none text-[13px] font-medium text-white transition-all duration-200 disabled:opacity-40'
  const BTN_GHOST = 'flex items-center gap-2 h-9 px-4 rounded-none text-[13px] text-[#6B6B6B] border border-[#E8E8E8] hover:bg-[#F5F5F0] transition-all duration-200'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" onClick={close} />
      <div className="relative bg-white rounded-none shadow-[0_24px_48px_rgba(0,0,0,0.18)] w-full max-w-md mx-4 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#F0F0EB]" style={{ background: '#FAFAF8' }}>
          <div>
            <p className="text-[12px] uppercase tracking-[0.06em] font-medium text-[#6B6B6B] mb-1"
              style={{ fontFamily: 'var(--font-league-spartan)' }}>
              {eyebrow}
            </p>
            <p className="text-[#0A0A0A] leading-none"
              style={{ fontFamily: 'var(--font-cormorant)', fontSize: 20, fontWeight: 300 }}>
              {orderLabel}
            </p>
          </div>
          <button onClick={close} className="p-2 rounded-none text-[#6B6B6B] hover:text-[#0A0A0A] hover:bg-[#F0F0EB] transition-all duration-200">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          {warning && (
            <div className="p-3 bg-[#7A5C1E]/8 border border-[#7A5C1E]/20 rounded-none text-[12px]"
              style={{ fontFamily: 'var(--font-league-spartan)', color: '#5C4415' }}>
              {warning}
            </div>
          )}

          {children}

          {error && <p className="text-[12px] text-[#8B1E3F]" style={{ fontFamily: 'var(--font-league-spartan)' }}>{error}</p>}

          <div className="flex items-center gap-3 pt-1">
            <button
              onClick={onSubmit}
              disabled={submitting || submitDisabled}
              className={BTN_PRIMARY}
              style={{ background: submitColor, fontFamily: 'var(--font-league-spartan)', flex: 1, justifyContent: 'center' }}
            >
              {submitting ? busyLabel : submitLabel}
            </button>
            <button onClick={close} className={BTN_GHOST} style={{ fontFamily: 'var(--font-league-spartan)' }}>
              Abbrechen
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

const CANCELLATION_BADGE = 'text-[12px] uppercase tracking-[0.06em] px-1.5 py-0.5 rounded border transition-all duration-150'

// Owns every rendering of an order item's per-item cancellation state, so admin (Orders.tsx) and
// vendor (Fulfillment.tsx) always agree on what "cancelled" or "cancellation in flight" looks
// like — sibling to StatusBadge, not folded into it, because these states apply to one line item
// rather than a whole order/return/brand, and PENDING can render as a clickable action.
export function ItemCancellationBadge({
  item, variant = 'status', onReconcile,
}: {
  item: Pick<ApiOrderItem, 'cancellationState' | 'cancelledAt'>
  /** 'status' names what happened (Storniert / Klären… / Storno läuft…); 'do-not-ship' just
   *  flags the item as excluded from this brand's fulfilment, regardless of which non-active
   *  state it's in. */
  variant?: 'status' | 'do-not-ship'
  onReconcile?: () => void
}) {
  if (isItemActive(item)) return null

  if (variant === 'do-not-ship') {
    return <span className={cn(CANCELLATION_BADGE, 'bg-[#8B1E3F]/6 text-[#8B1E3F] border-[#8B1E3F]/25')}>Nicht versenden</span>
  }

  if (item.cancellationState === 'CANCELLED') {
    return <span className={cn(CANCELLATION_BADGE, 'bg-[#8B1E3F]/6 text-[#8B1E3F] border-[#8B1E3F]/25')}>Storniert</span>
  }

  // PENDING
  if (onReconcile && canReconcileItem(item)) {
    return (
      <button onClick={onReconcile} className={cn(CANCELLATION_BADGE, 'bg-[#7A5C1E]/8 text-[#7A5C1E] border-[#7A5C1E]/25 hover:bg-[#7A5C1E]/8')}>
        Klären…
      </button>
    )
  }
  return <span className={cn(CANCELLATION_BADGE, 'bg-[#7A5C1E]/8 text-[#7A5C1E] border-[#7A5C1E]/25')}>Storno läuft…</span>
}

export function PageHeader({
  eyebrow, title, italicTitle, joined, sub, actions,
}: {
  eyebrow?: string
  title: string
  italicTitle?: string
  /** One compound word (Marken|verwaltung): no space and no italic, so it reads as one word. */
  joined?: boolean
  sub?: string
  actions?: ReactNode
  noBorder?: boolean
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4 mb-7">
      <div className="min-w-0">
        {eyebrow && <p className="mb-2 text-[13px] text-[#6B6B6B]">{eyebrow}</p>}
        <h1 className="m-0 text-[#0A0A0A]"
          style={{ fontFamily: 'var(--font-cormorant)', fontWeight: 400, fontSize: 'clamp(2rem, 3.4vw, 2.75rem)', lineHeight: 1.05, overflowWrap: 'anywhere' }}>
          {title}{italicTitle && <>{!joined && ' '}<em style={{ fontStyle: joined ? 'normal' : 'italic' }}>{italicTitle}</em></>}
        </h1>
        {sub && <p className="mt-2.5 max-w-[620px] text-[14px] leading-relaxed text-[#6B6B6B]">{sub}</p>}
      </div>
      {actions && <div className="min-w-0 max-w-full flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

/** Hairlines come from the 1px gaps, so they stay correct at every column count. */
export function KPIGrid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-px bg-[#E8E8E8] border border-[#E8E8E8]">
      {children}
    </div>
  )
}

export function Sparkline({
  data, tone = 'neutral', onDark = false, height = 24,
}: {
  data: number[]
  tone?: 'up' | 'down' | 'neutral'
  onDark?: boolean
  height?: number
}) {
  if (!data || data.length < 2) return null
  const W = 100
  const H = height
  const min = Math.min(...data)
  const max = Math.max(...data)
  const range = max - min || 1
  const step = W / (data.length - 1)
  const pts = data
    .map((v, i) => `${(i * step).toFixed(1)},${(H - 2 - ((v - min) / range) * (H - 4)).toFixed(1)}`)
    .join(' ')
  const stroke = onDark
    ? 'rgba(255,255,255,0.5)'
    : tone === 'up' ? '#1A5A3C' : tone === 'down' ? '#8B1E3F' : '#9B9B9B'
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={height}
      preserveAspectRatio="none" style={{ display: 'block', overflow: 'visible' }}>
      <polyline points={pts} fill="none" stroke={stroke}
        strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function TrendIndicator({
  delta, period, inverse = false, onDark = false,
}: {
  delta: string
  period?: string
  inverse?: boolean
  onDark?: boolean
}) {
  const raw: 'up' | 'down' | 'neutral' =
    delta.startsWith('+') ? 'up' : delta.startsWith('-') ? 'down' : 'neutral'
  const eff = inverse
    ? (raw === 'up' ? 'down' : raw === 'down' ? 'up' : 'neutral')
    : raw
  const arrow = raw === 'up' ? '▲' : raw === 'down' ? '▼' : '—'
  const color = onDark
    ? (eff === 'up' ? 'rgba(134,239,172,0.9)' : eff === 'down' ? 'rgba(252,165,165,0.85)' : 'rgba(255,255,255,0.4)')
    : (eff === 'up' ? '#1A5A3C' : eff === 'down' ? '#8B1E3F' : '#6B6B6B')
  const bg = onDark
    ? 'rgba(255,255,255,0.09)'
    : eff === 'up' ? 'rgba(26,90,60,0.07)' : eff === 'down' ? 'rgba(139,30,63,0.07)' : 'rgba(107,107,107,0.06)'
  return (
    <span className="inline-flex items-center gap-1.5" style={{ fontFamily: 'var(--font-league-spartan)' }}>
      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md" style={{ background: bg }}>
        <span style={{ fontSize: 7, color, lineHeight: 1 }}>{arrow}</span>
        <span className="font-semibold tabular-nums" style={{ fontSize: 12, color, letterSpacing: '0.01em' }}>
          {delta}
        </span>
      </span>
      {period && (
        <span style={{ fontSize: 12, color: onDark ? 'rgba(255,255,255,0.75)' : '#6B6B6B' }}>
          {period}
        </span>
      )}
    </span>
  )
}

export const orderCount = (n: number) => `${n} Bestellung${n === 1 ? '' : 'en'}`

export function KPICell({
  label, value, unit, sub, accent,
  delta, period, spark, inverseTrend,
}: {
  label: string
  value: string | number
  unit?: string
  sub?: string
  accent?: boolean
  delta?: string
  period?: string
  spark?: number[]
  inverseTrend?: boolean
}) {
  const rawTone: 'up' | 'down' | 'neutral' = delta
    ? (delta.startsWith('+') ? 'up' : delta.startsWith('-') ? 'down' : 'neutral')
    : 'neutral'
  const sparkTone = inverseTrend
    ? (rawTone === 'up' ? 'down' : rawTone === 'down' ? 'up' : 'neutral')
    : rawTone
  const showDelta = !!delta && delta !== '—'

  return (
    <div className={cn('min-w-0 px-4 py-5 sm:px-6', accent ? 'bg-[#370E4D]' : 'bg-white')}>
      <p className={cn('text-[13px] mb-2.5', accent ? 'text-white/75' : 'text-[#6B6B6B]')}>{label}</p>
      <p className={cn('leading-none', accent ? 'text-white' : 'text-[#0A0A0A]')}
        style={{ fontFamily: 'var(--font-cormorant)', fontSize: 'clamp(1.6rem, 2.5vw, 2.25rem)', fontWeight: 500 }}>
        {value}
        {unit && <span className={cn('ml-1 text-[14px]', accent ? 'text-white/75' : 'text-[#6B6B6B]')} style={{ fontFamily: 'var(--font-league-spartan)' }}>{unit}</span>}
      </p>
      {showDelta && (
        <div className="mt-2.5"><TrendIndicator delta={delta!} period={period} inverse={inverseTrend} onDark={accent} /></div>
      )}
      {sub && <p className={cn('mt-2 text-[13px] leading-snug', accent ? 'text-white/75' : 'text-[#6B6B6B]')}>{sub}</p>}
      {spark && spark.length >= 2 && spark.some(v => v !== spark[0]) && (
        <div className="mt-3.5"><Sparkline data={spark} tone={accent ? 'neutral' : sparkTone} onDark={accent} /></div>
      )}
    </div>
  )
}

export function StatCard({
  label, value, sub, icon, accent,
}: {
  label: string
  value: string | number
  sub?: string
  icon?: ReactNode
  accent?: boolean
}) {
  return (
    <Card
      className={cn(
        'border transition-all duration-200 hover:shadow-[0_4px_20px_rgba(0,0,0,0.08)] group',
        accent
          ? 'border-[#370E4D]/30 shadow-[0_2px_12px_rgba(55,14,77,0.18)]'
          : 'border-[#E8E8E8] bg-white shadow-[0_1px_4px_rgba(0,0,0,0.04)]'
      )}
      style={accent ? { background: 'linear-gradient(135deg, #3D1055 0%, #370E4D 55%, #2E0A42 100%)' } : undefined}
    >
      <CardHeader className="pb-1 pt-5 px-5">
        <CardTitle
          className={cn(
            'text-[12px] uppercase tracking-[0.06em] flex items-center gap-2',
            accent ? 'text-white/55' : 'text-[#6B6B6B]'
          )}
          style={{ fontFamily: 'var(--font-league-spartan)', fontWeight: 400 }}
        >
          {icon && (
            <span className={cn(
              'inline-flex items-center justify-center w-5 h-5 rounded-md',
              accent ? 'bg-white/10' : 'bg-[#F5F5F0]'
            )}>
              {icon}
            </span>
          )}
          {label}
        </CardTitle>
      </CardHeader>
      <CardContent className="px-5 pb-5">
        <p className={cn(
          'text-[22px] font-semibold tracking-tight leading-none mt-1',
          accent ? 'text-white' : 'text-[#0A0A0A]'
        )}>
          {value}
        </p>
        {sub && (
          <p className={cn(
            'text-[12px] mt-2',
            accent ? 'text-white/45' : 'text-[#6B6B6B]'
          )}>
            {sub}
          </p>
        )}
      </CardContent>
    </Card>
  )
}

export function SectionCard({
  title, count, note, children, action,
}: {
  title: string
  count?: number
  /** What the figures below count. */
  note?: string
  children: ReactNode
  action?: ReactNode
}) {
  return (
    <section className="bg-white border border-[#E8E8E8]">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-[#E8E8E8]">
        <h2 className="text-[15px] font-semibold text-[#0A0A0A] flex items-baseline gap-2">
          {title}
          {count !== undefined && <span className="text-[14px] font-normal text-[#6B6B6B]">{count}</span>}
        </h2>
        {action}
      </div>
      {note && <p className="px-4 sm:px-6 py-3 border-b border-[#E8E8E8] text-[13px] leading-snug text-[#6B6B6B]">{note}</p>}
      <div className="overflow-x-auto">{children}</div>
    </section>
  )
}

export function EmptyState({ message }: { message: string }) {
  return <p className="px-6 py-14 text-center text-[14px] text-[#6B6B6B]">{message}</p>
}

export function Loader() {
  return (
    <div className="flex items-center justify-center py-20">
      <div className="relative w-7 h-7">
        <div className="absolute inset-0 rounded-full border-2 border-[#E8E8E8]" />
        <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-[#370E4D] animate-spin" />
      </div>
    </div>
  )
}

export function TH({ children, right }: { children?: ReactNode; right?: boolean }) {
  return (
    <th scope="col" className={cn('text-[13px] text-[#6B6B6B] font-normal py-3 px-4 first:pl-4 sm:first:pl-6 border-b border-[#E8E8E8] whitespace-nowrap', right ? 'text-right' : 'text-left')}>
      {children}
    </th>
  )
}

export function TD({ children, className }: { children: ReactNode; className?: string }) {
  return <td className={cn('py-3.5 px-4 first:pl-4 sm:first:pl-6 text-[14px]', className)}>{children}</td>
}

export function TableRow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <tr className={cn('border-b border-[#EFEFEA] last:border-b-0 transition-colors duration-200 hover:bg-[#FAFAF8]', className)}>
      {children}
    </tr>
  )
}

/* ── Platform Health / Skill Visualization ───────────────────── */

export function HealthBar({
  label, value, sub, color = '#370E4D',
}: {
  label: string
  /** null when it is not known: no percentage, `sub` says why. */
  value: number | null
  sub?: string
  color?: string
}) {
  const pct = Math.min(100, Math.max(0, value ?? 0))
  return (
    <div>
      <div className="flex items-baseline justify-between mb-2">
        <p className="text-[14px] text-[#0A0A0A]">{label}</p>
        {value !== null && <span className="text-[14px] font-semibold" style={{ color }}>{pct}%</span>}
      </div>
      <div className="h-1 bg-[#EFEFEA]"><div className="dash-bar h-full" style={{ width: `${pct}%`, backgroundColor: color }} /></div>
      {sub && <p className="text-[13px] text-[#6B6B6B] mt-1.5">{sub}</p>}
    </div>
  )
}

export function MetricBadge({
  label, value, variant = 'default',
}: {
  label: string
  value: string | number
  variant?: 'default' | 'purple' | 'success' | 'warning' | 'danger'
}) {
  const styles = {
    default: 'bg-[#F5F5F0] text-[#2D2D2D] border-[#E8E8E8]',
    purple:  'bg-[#370E4D]/8 text-[#370E4D] border-[#370E4D]/15',
    success: 'bg-[#1A5A3C]/6 text-[#1A5A3C] border-[#1A5A3C]/25',
    warning: 'bg-[#7A5C1E]/8 text-[#7A5C1E] border-[#7A5C1E]/25',
    danger:  'bg-[#8B1E3F]/6 text-[#8B1E3F] border-[#8B1E3F]/25',
  }

  return (
    <div className={cn(
      'inline-flex flex-col items-center px-4 py-3 rounded-xl border transition-all duration-200 hover:shadow-sm cursor-default',
      styles[variant]
    )}>
      <span className="text-[18px] font-semibold tabular-nums leading-none">{value}</span>
      <span className="text-[12px] uppercase tracking-[0.1em] mt-1.5 opacity-70"
        style={{ fontFamily: 'var(--font-league-spartan)' }}>
        {label}
      </span>
    </div>
  )
}

export function SelectFilter({
  value, onChange, options,
}: {
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string; disabled?: boolean }[]
}) {
  return (
    <div className="relative flex-shrink-0">
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        className="h-10 pl-3 pr-8 text-[14px] border border-[#E8E8E8] bg-white focus:outline-none focus:border-[#370E4D] transition-colors duration-200 appearance-none"
        style={{
          fontFamily: 'var(--font-league-spartan)',
          letterSpacing: '0.03em',
          color: '#0A0A0A',
        }}
      >
        {options.map(o => (
          <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>
        ))}
      </select>
      <svg className="absolute right-2.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 pointer-events-none text-[#6B6B6B]"
        viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M2 3.5l3 3 3-3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  )
}

export function FilterBar({
  options, value, onChange,
}: {
  options: { id: string; label: string }[]
  value: string
  onChange: (v: string) => void
}) {
  return (
    <div className="max-w-full overflow-x-auto bg-white border border-[#E8E8E8]">
      <div className="flex w-max">
        {options.map(opt => (
          <button key={opt.id} type="button" onClick={() => onChange(opt.id)} aria-pressed={value === opt.id}
            className={cn('h-10 px-4 text-[14px] whitespace-nowrap transition-colors duration-200',
              value === opt.id ? 'bg-[#370E4D] text-white' : 'text-[#6B6B6B] hover:text-[#0A0A0A] hover:bg-[#F5F5F0]')}>
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export function SearchInput({
  value, onChange, placeholder,
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
}) {
  return (
    <div className="relative">
      <svg
        className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#6B6B6B]"
        fill="none" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.5"
      >
        <circle cx="6.5" cy="6.5" r="4.5" />
        <path d="M10 10l3 3" strokeLinecap="round" />
      </svg>
      <input
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={e => onChange(e.target.value)}
        className="w-full h-10 pl-9 pr-4 text-[14px] border border-[#E8E8E8] bg-white focus:outline-none focus:border-[#370E4D] transition-colors duration-200 placeholder:text-[#767676]"
        style={{ fontFamily: 'var(--font-league-spartan)' }}
      />
    </div>
  )
}

export function InlineInput({
  value, onChange, onKeyDown, placeholder, autoFocus,
}: {
  value: string
  onChange: (v: string) => void
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void
  placeholder?: string
  autoFocus?: boolean
}) {
  return (
    <input
      type="text"
      placeholder={placeholder}
      value={value}
      onChange={e => onChange(e.target.value)}
      onKeyDown={onKeyDown}
      autoFocus={autoFocus}
      className="flex-1 text-[13px] border border-[#E8E8E8] bg-white rounded-xl px-4 py-2.5 focus:outline-none focus:border-[#370E4D]/40 focus:ring-2 focus:ring-[#370E4D]/8 transition-all duration-200"
      style={{ fontFamily: 'var(--font-league-spartan)' }}
    />
  )
}

export function fmt(date: string) {
  try { return new Date(date).toLocaleDateString('de-DE') } catch { return '—' }
}

export function fmtEur(n: number | undefined | null) {
  const num = Number(n ?? 0)
  return `€ ${num.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function dailyCounts(items: { createdAt: string }[], days = 7): number[] {
  const now = Date.now()
  const buckets = Array<number>(days).fill(0)
  items.forEach(item => {
    const d = Math.floor((now - new Date(item.createdAt).getTime()) / 86400000)
    if (d >= 0 && d < days) buckets[days - 1 - d]++
  })
  return buckets
}

export function dailySumByKey<T extends { createdAt: string }>(
  items: T[], key: keyof T, days = 7,
): number[] {
  const now = Date.now()
  const buckets = Array<number>(days).fill(0)
  items.forEach(item => {
    const d = Math.floor((now - new Date(item.createdAt).getTime()) / 86400000)
    if (d >= 0 && d < days) {
      const raw = item[key]
      buckets[days - 1 - d] += typeof raw === 'number' ? raw : 0
    }
  })
  return buckets
}

export function weekDeltaStr(cur: number, prev: number): string {
  if (cur === 0 && prev === 0) return '—'
  if (prev === 0) return cur > 0 ? `+${cur}` : '—'
  const pct = Math.round(((cur - prev) / prev) * 100)
  return pct >= 0 ? `+${pct}%` : `${pct}%`
}
