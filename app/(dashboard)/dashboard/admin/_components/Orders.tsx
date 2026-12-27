'use client'

import React, { useState, useEffect } from 'react'
import { adminApi, FetchError } from '@/lib/api'
import type { ApiOrder, ApiOrderItem, AdminCustomer, CancelReason, OrderStatus } from '@/types/api'
import UpsellMarginBox from './UpsellMarginBox'
import { PageHeader, SectionCard, StatusBadge, ActionDialog, ItemCancellationBadge, EmptyState, Loader, SearchInput, SelectFilter, TH, TD, TableRow, fmt, fmtEur, statusLabel } from './shared'
import { ChevronDown, ChevronUp, XCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import OrderItemThumb from '@/components/ui/OrderItemThumb'
import { canCancelOrder } from '@/lib/canCancelOrder'
import { parseUtc } from '@/lib/api/modules/paymentAlertsApi'
import { isItemActive, hasNonActiveItems } from '@/lib/orderItemCancellation'
import { describeOrderItem } from '@/lib/orderItemDisplay'
import { mergeOrderUpdate } from '@/lib/mergeOrderUpdate'
import { cancelOrderErrorMessage } from '@/lib/api/errorCopy'
import { cancelOrderItems, reconcileCancelledItem } from '@/lib/orderItemCancellationActions'
import { shippingAddressLines } from '@/lib/orderAddress'
import { orderCustomerLabel } from '@/lib/orderCustomer'
import OrderRefundPreview from './OrderRefundPreview'

type Filter = 'all' | 'PENDING' | 'PAID' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED' | 'RETURN_REQUESTED' | 'REFUNDED' | 'SHIPPING_PROBLEM' | 'AWAITING_ADMIN' | 'MANUAL_REVIEW'

const ORDER_STATUSES: { id: Filter; label: string }[] = [
  { id: 'all',              label: 'Alle' },
  { id: 'PENDING',          label: 'Ausstehend' },
  { id: 'PAID',             label: 'Bezahlt' },
  { id: 'SHIPPED',          label: 'Versandt' },
  { id: 'DELIVERED',        label: 'Geliefert' },
  { id: 'SHIPPING_PROBLEM', label: 'Versandproblem' },
  { id: 'AWAITING_ADMIN',   label: 'Auf Admin wartend' },
  { id: 'MANUAL_REVIEW',    label: 'Manuelle Überprüfung' },
  { id: 'RETURN_REQUESTED', label: 'Rückgabe' },
  { id: 'CANCELLED',        label: 'Storniert' },
  { id: 'REFUNDED',         label: 'Erstattet' },
]

/** A brand reported a problem that is still open. The backend keeps the PROBLEM row after a cancel. */
const hasReportedProblem = (o: ApiOrder) =>
  ['PAID', 'PARTIALLY_SHIPPED', 'SHIPPING_PROBLEM'].includes(o.status) && (o.shipments ?? []).some(s => s.status === 'PROBLEM')

// Statuses without a tab of their own. A new one that is missing here does not compile.
const SHARED_TAB: Record<string, Filter | undefined> = {
  PARTIALLY_SHIPPED: 'SHIPPED',
  RETURN_APPROVED: 'RETURN_REQUESTED',
  RETURN_RECEIVED: 'RETURN_REQUESTED',
} satisfies Record<Exclude<OrderStatus, Filter>, Filter>

// These two go to the customer or start a legal period, and neither can be taken back.
const STATUS_CONSEQUENCE: Record<string, string | undefined> = {
  SHIPPED: 'Alle Marken dieser Bestellung werden als versandt markiert. Für jede Marke, die noch nicht versandt hatte, bekommt der Kunde jetzt eine E-Mail zum Versand. Das lässt sich nicht zurücknehmen.',
  DELIVERED: 'Die Bestellung gilt ab jetzt als geliefert. Damit beginnt für den Kunden die Widerrufsfrist von 14 Tagen. Das lässt sich nicht zurücknehmen.',
} satisfies Partial<Record<OrderStatus, string>>

function statusChangeError(err: unknown): string {
  if (!(err instanceof FetchError) || err.status >= 500) {
    return 'Keine klare Antwort vom Server. Bitte die Seite neu laden und den Status prüfen.'
  }
  const refused = /^Invalid status transition: (\w+) → (\w+)$/.exec(err.message)
  return refused
    ? `Nicht möglich: Der Status kann nicht von „${statusLabel(refused[1])}“ auf „${statusLabel(refused[2])}“ geändert werden.`
    : err.message
}

function ActionBtn({
  onClick, disabled, variant, children,
}: {
  onClick: () => void
  disabled?: boolean
  variant: 'danger' | 'success' | 'purple' | 'ghost'
  children: React.ReactNode
}) {
  const styles = {
    danger:  'border-[#8B1E3F]/25 text-[#8B1E3F] hover:bg-[#8B1E3F] hover:text-white hover:border-[#8B1E3F]',
    success: 'border-[#1A5A3C]/25 text-[#1A5A3C] hover:bg-[#1A5A3C] hover:text-white hover:border-[#1A5A3C]',
    purple:  'border-[#370E4D]/30 text-[#370E4D] hover:bg-[#370E4D] hover:text-white hover:border-[#370E4D]',
    ghost:   'border-[#E8E8E8] text-[#6B6B6B] hover:bg-[#F5F5F0] hover:text-[#2D2D2D]',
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

// ─── Shared Styles ────────────────────────────────────────────────────────────
const LABEL = 'block text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] font-medium mb-1.5'
const INPUT = 'w-full text-[14px] border border-[#E8E8E8] bg-white rounded-none px-3.5 py-2.5 focus:outline-none focus:border-[#370E4D]/50 focus:ring-2 focus:ring-[#370E4D]/8 transition-all duration-200 placeholder:text-[#767676]'

const CANCEL_REASONS: { value: CancelReason; label: string }[] = [
  { value: 'FRAUD_SUSPICION', label: 'Verdacht auf Betrug' },
  { value: 'OUT_OF_STOCK', label: 'Ausverkauft' },
  { value: 'CUSTOMER_REQUEST', label: 'Kundenwunsch' },
  { value: 'TECHNICAL_ERROR', label: 'Technischer Fehler' },
  { value: 'OTHER', label: 'Sonstiges' },
]

// Declared at module scope (not nested in Orders()) so React doesn't recreate the component
// type — and reset its internal state — on every render of the parent.
function ItemCancelModal({
  order,
  itemIds,
  onClose,
  onSuccess,
  onOrderRefreshed,
}: {
  order: ApiOrder
  itemIds: string[]
  onClose: () => void
  onSuccess: (updated: ApiOrder) => void
  onOrderRefreshed: (updated: ApiOrder) => void
}) {
  const [reason, setReason] = useState<CancelReason>('OTHER')
  const [note, setNote] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function submit() {
    setSubmitting(true)
    setErr(null)
    const outcome = await cancelOrderItems(order.id, itemIds, reason, note.trim() || undefined)
    if (outcome.ok) {
      onSuccess(outcome.order)
    } else {
      // A 409 can mean the refund outcome is unknown and the item is now PENDING — refresh so
      // the admin sees the current state without closing the dialog.
      if (outcome.refreshedOrder) onOrderRefreshed(outcome.refreshedOrder)
      setErr(outcome.message)
    }
    setSubmitting(false)
  }

  return (
    <ActionDialog
      eyebrow="Artikel stornieren"
      orderLabel={order.orderNumber ?? `#${String(order.id).slice(0, 8).toUpperCase()}`}
      warning={`⚠️ ${itemIds.length} Artikel werden storniert. Der gezahlte Betrag für diese Artikel wird automatisch erstattet.`}
      error={err}
      submitLabel="Stornieren"
      busyLabel="Wird storniert…"
      submitting={submitting}
      submitColor="#8B1E3F"
      onSubmit={submit}
      onClose={onClose}
    >
      <div>
        <label className={LABEL} style={{ fontFamily: 'var(--font-league-spartan)' }}>Grund *</label>
        <select
          value={reason}
          onChange={e => setReason(e.target.value as CancelReason)}
          className={INPUT}
          style={{ fontFamily: 'var(--font-league-spartan)' }}
        >
          {CANCEL_REASONS.map(r => (
            <option key={r.value} value={r.value}>{r.label}</option>
          ))}
        </select>
      </div>

      <div>
        <label className={LABEL} style={{ fontFamily: 'var(--font-league-spartan)' }}>Notiz (optional, max 500 Zeichen)</label>
        <textarea
          rows={3}
          className={INPUT}
          value={note}
          onChange={e => setNote(e.target.value.slice(0, 500))}
          placeholder="z.B. Artikel am Lager beschädigt…"
          style={{ fontFamily: 'var(--font-league-spartan)', resize: 'vertical' }}
        />
      </div>
    </ActionDialog>
  )
}

function ReconcileModal({
  order,
  item,
  onClose,
  onResolved,
  onOrderRefreshed,
}: {
  order: ApiOrder
  item: ApiOrderItem
  onClose: () => void
  onResolved: (updated: ApiOrder) => void
  onOrderRefreshed: (updated: ApiOrder) => void
}) {
  const [action, setAction] = useState<'RECORD' | 'RELEASE'>('RECORD')
  const [refundId, setRefundId] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function submit() {
    if (!item.cancellationClaimKey) { setErr('Kein Claim-Key auf diesem Artikel gefunden.'); return }
    if (action === 'RECORD' && !refundId.trim()) { setErr('Erstattungs-ID ist für "Erstattung gefunden" erforderlich.'); return }
    setSubmitting(true)
    setErr(null)
    const outcome = await reconcileCancelledItem(
      order.id,
      item.cancellationClaimKey,
      action,
      action === 'RECORD' ? refundId.trim() : undefined,
    )
    if (outcome.ok) {
      onResolved(outcome.order)
    } else {
      // A 409 can mean the claim was already settled elsewhere — refresh so the admin sees the
      // current state without closing the dialog.
      if (outcome.refreshedOrder) onOrderRefreshed(outcome.refreshedOrder)
      setErr(outcome.message)
    }
    setSubmitting(false)
  }

  return (
    <ActionDialog
      eyebrow="Storno klären"
      orderLabel={order.orderNumber ?? `#${String(order.id).slice(0, 8).toUpperCase()}`}
      warning="⚠️ Prüfe zuerst in Mollie, ob eine Erstattung für diesen Artikel existiert, bevor du hier etwas bestätigst."
      error={err}
      submitLabel="Bestätigen"
      busyLabel="Wird geklärt…"
      submitting={submitting}
      submitColor="#370E4D"
      onSubmit={submit}
      onClose={onClose}
    >
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setAction('RECORD')}
          className="flex-1 h-9 text-[13px] font-medium border transition-all duration-150"
          style={{ fontFamily: 'var(--font-league-spartan)', background: action === 'RECORD' ? '#370E4D' : '#fff', color: action === 'RECORD' ? '#fff' : '#6B6B6B', borderColor: action === 'RECORD' ? '#370E4D' : '#E8E8E8' }}
        >
          Erstattung gefunden
        </button>
        <button
          type="button"
          onClick={() => setAction('RELEASE')}
          className="flex-1 h-9 text-[13px] font-medium border transition-all duration-150"
          style={{ fontFamily: 'var(--font-league-spartan)', background: action === 'RELEASE' ? '#370E4D' : '#fff', color: action === 'RELEASE' ? '#fff' : '#6B6B6B', borderColor: action === 'RELEASE' ? '#370E4D' : '#E8E8E8' }}
        >
          Keine Erstattung
        </button>
      </div>

      {action === 'RECORD' && (
        <div>
          <label className={LABEL} style={{ fontFamily: 'var(--font-league-spartan)' }}>Mollie-Erstattungs-ID *</label>
          <input
            type="text"
            className={INPUT}
            value={refundId}
            onChange={e => setRefundId(e.target.value.slice(0, 64))}
            placeholder="re_..."
            style={{ fontFamily: 'monospace' }}
          />
        </div>
      )}
    </ActionDialog>
  )
}

function CancelModal({
  order,
  onClose,
  onCancelled,
}: {
  order: ApiOrder
  onClose: () => void
  onCancelled: (updated: ApiOrder) => void
}) {
  const [reason, setReason] = useState<CancelReason>('OTHER')
  const [note, setNote] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const isPaid = !!order.paidAt || order.status === 'PAID'

  async function submit() {
    setSubmitting(true)
    setErr(null)
    try {
      const updated = await adminApi.orders.cancel(order.id, reason, note.trim() || undefined)
      onCancelled(updated)
    } catch (e: unknown) {
      const msg = cancelOrderErrorMessage(
        order.status,
        e instanceof Error ? e.message : 'Stornierung fehlgeschlagen.',
        e instanceof FetchError ? e.status : 0,
      )
      setErr(msg)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <ActionDialog
      eyebrow="Bestellung stornieren"
      orderLabel={order.orderNumber ?? `#${String(order.id).slice(0, 8).toUpperCase()}`}
      warning={isPaid ? '⚠️ Diese Bestellung wurde bezahlt. Der vollständige Betrag wird automatisch an den Kunden erstattet und per E-Mail bestätigt.' : undefined}
      error={err}
      submitLabel="Stornieren"
      busyLabel="Wird storniert…"
      submitting={submitting}
      submitColor="#8B1E3F"
      onSubmit={submit}
      onClose={onClose}
    >
      <div>
        <label className={LABEL} style={{ fontFamily: 'var(--font-league-spartan)' }}>Grund *</label>
        <select
          value={reason}
          onChange={e => setReason(e.target.value as CancelReason)}
          className={INPUT}
          style={{ fontFamily: 'var(--font-league-spartan)' }}
        >
          {CANCEL_REASONS.map(r => (
            <option key={r.value} value={r.value}>{r.label}</option>
          ))}
        </select>
      </div>

      <div>
        <label className={LABEL} style={{ fontFamily: 'var(--font-league-spartan)' }}>Notiz (optional, max 500 Zeichen)</label>
        <textarea
          rows={3}
          className={INPUT}
          value={note}
          onChange={e => setNote(e.target.value.slice(0, 500))}
          placeholder="z.B. Artikel am Lager beschädigt, Betrug erkannt…"
          style={{ fontFamily: 'var(--font-league-spartan)', resize: 'vertical' }}
        />
      </div>
    </ActionDialog>
  )
}

export default function Orders({ customers = [] }: { customers?: AdminCustomer[] }) {
  const [orders, setOrders]     = useState<ApiOrder[]>([])
  const [loading, setLoading]   = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [filter, setFilter]     = useState<Filter>('all')
  const [search, setSearch]     = useState('')
  const [expanded, setExpanded] = useState<string | null>(null)
  const [acting, setActing]     = useState<string | null>(null)
  const [statusInput, setStatusInput] = useState('')
  const [statusConfirm, setStatusConfirm] = useState<{ order: ApiOrder; status: string } | null>(null)
  const [statusError, setStatusError] = useState<{ orderId: string; message: string } | null>(null)
  const [amountFilter, setAmountFilter] = useState<string>('all')
  const [sortBy, setSortBy]             = useState<string>('newest')
  const [cancelOrderData, setCancelOrderData] = useState<{ order: ApiOrder; showDialog: boolean } | null>(null)
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([])
  const [itemCancelTarget, setItemCancelTarget] = useState<ApiOrder | null>(null)
  const [reconcileTarget, setReconcileTarget] = useState<{ order: ApiOrder; item: ApiOrderItem } | null>(null)

  useEffect(() => {
    adminApi.orders.getAll()
      .then(setOrders)
      .catch(() => setLoadError('Bestellungen konnten nicht geladen werden.'))
      .finally(() => setLoading(false))
  }, [])

  const visible = (() => {
    const q = search.toLowerCase()
    let arr = orders.filter(o => {
      const cLabel = orderCustomerLabel(o, customers).toLowerCase()
      const matchSearch = !q || String(o.orderNumber ?? '').toLowerCase().includes(q) || String(o.id).toLowerCase().includes(q) || (o.buyerEmail ?? '').toLowerCase().includes(q) || cLabel.includes(q)
      if (!matchSearch) return false
      if (filter === 'SHIPPING_PROBLEM' && hasReportedProblem(o)) return true
      if (filter !== 'all') return (SHARED_TAB[o.status] ?? o.status) === filter
      return true
    })
    const amt = (o: ApiOrder) => o.total ?? o.totalAmount ?? 0
    if (amountFilter === 'lt50')    arr = arr.filter(o => amt(o) < 50)
    if (amountFilter === '50-100')  arr = arr.filter(o => amt(o) >= 50 && amt(o) < 100)
    if (amountFilter === '100-200') arr = arr.filter(o => amt(o) >= 100 && amt(o) < 200)
    if (amountFilter === '200-500') arr = arr.filter(o => amt(o) >= 200 && amt(o) < 500)
    if (amountFilter === 'gt500')   arr = arr.filter(o => amt(o) >= 500)
    return [...arr].sort((a, b) => {
      if (sortBy === 'highest') return amt(b) - amt(a)
      if (sortBy === 'lowest')  return amt(a) - amt(b)
      if (sortBy === 'oldest')  return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    })
  })()

  async function changeStatus(orderId: string, status: string) {
    setActing(orderId)
    setStatusError(null)
    try {
      const updated = await adminApi.orders.updateStatus(orderId, status)
      setOrders(prev => prev.map(o => o.id === orderId ? mergeOrderUpdate(o, updated) : o))
      setStatusConfirm(null)
    } catch (err) {
      setStatusError({ orderId, message: statusChangeError(err) })
    } finally { setActing(null); setStatusInput('') }
  }

  function openCancelDialog(order: ApiOrder) {
    setCancelOrderData({ order, showDialog: true })
  }

  function closeCancelDialog() {
    setCancelOrderData(null)
  }

  return (
    <div className="space-y-5">
      <PageHeader
       
        joined title="Bestell"
        italicTitle="verwaltung."
      />

      <div className="flex items-center gap-3 flex-wrap">
        {/* Scrollable pill filters for all 9 statuses */}
        <div className="flex items-center gap-0.5 bg-[#F5F5F0] border border-[#E8E8E8] rounded-xl p-1 overflow-x-auto">
          {ORDER_STATUSES.map(s => (
            <button
              key={s.id}
              onClick={() => setFilter(s.id)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-[12px] font-medium whitespace-nowrap transition-all duration-200 shrink-0',
                filter === s.id
                  ? 'bg-white text-[#370E4D] shadow-[0_1px_4px_rgba(0,0,0,0.08)] border border-[#E8E8E8]'
                  : 'text-[#6B6B6B] hover:text-[#2D2D2D]'
              )}
              style={{ fontFamily: 'var(--font-league-spartan)', letterSpacing: '0.03em' }}
            >
              {s.label}
            </button>
          ))}
        </div>
        <SelectFilter
          value={amountFilter}
          onChange={setAmountFilter}
          options={[
            { value: 'all',     label: 'Alle Beträge' },
            { value: 'lt50',    label: '< €50' },
            { value: '50-100',  label: '€50 – €100' },
            { value: '100-200', label: '€100 – €200' },
            { value: '200-500', label: '€200 – €500' },
            { value: 'gt500',   label: '> €500' },
          ]}
        />
        <SelectFilter
          value={sortBy}
          onChange={setSortBy}
          options={[
            { value: 'newest',  label: 'Neueste zuerst' },
            { value: 'oldest',  label: 'Älteste zuerst' },
            { value: 'highest', label: 'Höchster Betrag' },
            { value: 'lowest',  label: 'Niedrigster Betrag' },
          ]}
        />
        <div className="flex-1 min-w-[160px] max-w-xs">
          <SearchInput value={search} onChange={setSearch} placeholder="Order-ID, Kundenname…" />
        </div>
      </div>

      <SectionCard title="Bestellungen" count={loadError ? undefined : visible.length}>
        {loading ? <Loader /> : loadError ? <EmptyState message={loadError} /> : visible.length === 0 ? <EmptyState message="Keine Bestellungen gefunden." /> : (
          <table className="w-full">
            <thead>
              <tr>
                <TH>Bestellung</TH>
                <TH>Kunde</TH>
                <TH>Datum</TH>
                <TH>Betrag</TH>
                <TH>Artikel</TH>
                <TH>Status</TH>
                <TH>Tracking</TH>
                <TH></TH>
              </tr>
            </thead>
            <tbody>
              {visible.map(order => {
                // Item-level cancel is only offered on a paid-and-not-yet-fully-shipped order;
                // the backend still enforces the real rule (per-brand shipped state) and
                // answers 409 otherwise.
                const orderIsPaidish = order.status === 'PAID' || order.status === 'PARTIALLY_SHIPPED'
                return (
                <React.Fragment key={order.id}>
                  <TableRow>
                    <TD className="font-mono font-semibold text-[#0A0A0A]">{order.orderNumber ?? `#${String(order.id).slice(0, 8).toUpperCase()}`}</TD>
                    <TD className="text-[#6B6B6B]">{orderCustomerLabel(order, customers)}</TD>
                    <TD className="text-[#6B6B6B]">{fmt(order.createdAt)}</TD>
                    <TD className="font-medium text-[#0A0A0A]">{fmtEur(order.total ?? order.totalAmount)}</TD>
                    <TD className="text-[#6B6B6B]">{order.items?.length ?? 0}</TD>
                    <TD className="space-x-3">
                      <StatusBadge status={order.status} />
                      {hasReportedProblem(order) && order.status !== 'SHIPPING_PROBLEM' && <StatusBadge status="SHIPPING_PROBLEM" />}
                      {order.upsellOfferId != null && (
                        <span className="border border-[#370E4D]/25 px-2 py-0.5 text-[12px] text-[#370E4D]">Angebot</span>
                      )}
                    </TD>
                    <TD className="font-mono text-[12px] text-[#6B6B6B]">
                      {(order.shipments ?? [])
                        .filter(s => s.trackingNumber)
                        .map(s => [s.carrier, s.trackingNumber].filter(Boolean).join(' '))
                        .join(' · ') || '—'}
                    </TD>
                    <TD>
                      <button
                        onClick={() => { setExpanded(expanded === order.id ? null : order.id); setSelectedItemIds([]); setStatusInput('') }}
                        className="p-1.5 rounded-lg hover:bg-[#F5F5F0] text-[#6B6B6B] hover:text-[#6B6B6B] transition-all duration-200"
                      >
                        {expanded === order.id
                          ? <ChevronUp className="w-3.5 h-3.5" />
                          : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </TD>
                  </TableRow>

                  {expanded === order.id && (
                    <tr className="border-b border-[#F0F0EB]" style={{ background: '#F8F8F5' }}>
                      <td colSpan={8} className="px-6 py-5">
                        {(order.returns ?? []).some(r => r.status !== 'REFUNDED') && (
                          <div className="mb-5 max-w-xl">
                            <OrderRefundPreview
                              orderId={order.id}
                              onOrderUpdated={updated => setOrders(prev => prev.map(o => o.id === updated.id ? mergeOrderUpdate(o, updated) : o))}
                            />
                          </div>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-5">
                          <div>
                            <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] font-medium mb-2">Lieferadresse</p>
                            {order.shippingAddress ? (
                              <div className="text-[13px] text-[#0A0A0A] space-y-0.5">
                                {shippingAddressLines(order.shippingAddress).map((line, i) => (
                                  <p key={i} className={i === 0 ? undefined : 'text-[#6B6B6B]'}>{line}</p>
                                ))}
                                <p className="text-[#6B6B6B]">{order.shippingAddress.country}</p>
                              </div>
                            ) : <p className="text-[12px] text-[#6B6B6B]">—</p>}
                          </div>

                          <div>
                            <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] font-medium mb-2">Artikel</p>
                            <div className="space-y-2">
                              {order.items?.map(item => {
                                const d = describeOrderItem(item)
                                const active = isItemActive(item)
                                const canSelect = active && orderIsPaidish
                                return (
                                  <div key={item.id} className="flex items-center gap-2.5 text-[13px] text-[#0A0A0A]">
                                    {canSelect && (
                                      <input
                                        type="checkbox"
                                        checked={selectedItemIds.includes(item.id)}
                                        onChange={e => setSelectedItemIds(prev =>
                                          e.target.checked ? [...prev, item.id] : prev.filter(id => id !== item.id)
                                        )}
                                        className="accent-[#370E4D]"
                                      />
                                    )}
                                    <OrderItemThumb src={item.imageUrl} alt={d.label} width={30} />
                                    <span className={cn(!active && 'line-through text-[#6B6B6B]')}>
                                      {d.label} × {item.quantity}
                                      {d.variant && <span className="text-[#6B6B6B]"> · {d.variant}</span>}
                                      {d.unitPrice != null && <span className="text-[#6B6B6B]"> — {fmtEur(d.unitPrice)}</span>}
                                    </span>
                                    <ItemCancellationBadge item={item} onReconcile={() => setReconcileTarget({ order, item })} />
                                  </div>
                                )
                              })}
                              {selectedItemIds.length > 0 && (
                                <button
                                  onClick={() => setItemCancelTarget(order)}
                                  className="inline-flex items-center gap-1 h-7 px-2.5 mt-1 rounded-lg text-[12px] font-medium border border-[#8B1E3F]/25 text-[#8B1E3F] hover:bg-[#8B1E3F] hover:text-white hover:border-[#8B1E3F] transition-all duration-200"
                                >
                                  <XCircle className="w-3 h-3" /> Ausgewählte Artikel stornieren ({selectedItemIds.length})
                                </button>
                              )}
                            </div>
                          </div>

                          <div>
                            <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] font-medium mb-2">Info</p>
                            <div className="text-[13px] text-[#0A0A0A] space-y-1.5">
                              <div className="flex justify-between">
                                <span className="text-[#6B6B6B]">Erstellt</span>
                                <span>{fmt(order.createdAt)}</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-[#6B6B6B]">Aktualisiert</span>
                                <span>{order.updatedAt ? fmt(order.updatedAt) : '—'}</span>
                              </div>
                              {order.paidAt && (
                                <div className="flex justify-between">
                                  <span className="text-[#6B6B6B]">Bezahlt am</span>
                                  <span>{fmt(order.paidAt)}</span>
                                </div>
                              )}
                              <div className="flex justify-between items-center">
                                <span className="text-[#6B6B6B]">Status</span>
                                <StatusBadge status={order.status} />
                              </div>
                              {order.cancellationReason && (
                                <div className="flex justify-between">
                                  <span className="text-[#6B6B6B]">Storno-Grund</span>
                                  <span>{order.cancellationReason}</span>
                                </div>
                              )}
                              {order.refundTransactionId && (
                                <div className="flex justify-between">
                                  <span className="text-[#6B6B6B]">Erstattungs-ID</span>
                                  <span className="font-mono text-[12px] text-[#6B6B6B]">{order.refundTransactionId}</span>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>

                        <UpsellMarginBox order={order} />

                        {order.shipments && order.shipments.length > 0 && (
                          <div className="border-t border-[#EBEBEB] pt-4 mb-4">
                            <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] font-medium mb-2">Sendungen</p>
                            <div className="space-y-1">
                              {order.shipments.map(s => (
                                <div key={String(s.brandId)}>
                                  <div className="flex items-baseline justify-between gap-4 text-[13px]">
                                    <span className="text-[#0A0A0A]">{s.brandName}</span>
                                    <span className="text-[#6B6B6B] font-mono text-[12px]">
                                      {[s.carrier, s.trackingNumber].filter(Boolean).join(' ') || (s.status === 'PROBLEM' ? 'Problem gemeldet' : s.status)}
                                    </span>
                                  </div>
                                  {s.status === 'PROBLEM' && s.problemDescription && (
                                    <p className="text-[13px] text-[#7A5C1E] whitespace-pre-line break-words">
                                      {s.problemDescription}
                                      {s.problemReportedAt && ` (${parseUtc(s.problemReportedAt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })})`}
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="flex items-center gap-2 flex-wrap border-t border-[#EBEBEB] pt-4">
                          <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] font-medium mr-1">Aktionen</p>

                          <select
                            value={statusInput}
                            onChange={e => setStatusInput(e.target.value)}
                            className="text-[12px] border border-[#E8E8E8] bg-white px-2.5 py-1.5 rounded-lg focus:outline-none focus:border-[#370E4D]/40 focus:ring-2 focus:ring-[#370E4D]/8 transition-all duration-200"
                            style={{ fontFamily: 'var(--font-league-spartan)' }}
                          >
                            <option value="">Status ändern…</option>
                            {/* Nur Backend-OrderStatus-Werte; Stornieren/Refund laufen über die dedizierten Aktionen */}
                            {['PENDING','PAID','SHIPPED','DELIVERED','SHIPPING_PROBLEM','AWAITING_ADMIN','MANUAL_REVIEW']
                              // PAID would credit the brand although no money came in.
                              .filter(s => !(s === 'PAID' && order.status === 'PENDING'))
                              .map(s => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                          {statusInput && (
                            <button
                              disabled={acting === order.id}
                              onClick={() => {
                                setStatusError(null)
                                if (STATUS_CONSEQUENCE[statusInput]) setStatusConfirm({ order, status: statusInput })
                                else changeStatus(order.id, statusInput)
                              }}
                              className="inline-flex items-center h-7 px-3 rounded-lg text-[12px] font-medium text-white transition-all duration-200 disabled:opacity-40"
                              style={{ fontFamily: 'var(--font-league-spartan)', background: '#370E4D' }}
                            >
                              Speichern
                            </button>
                          )}

                          {canCancelOrder(order.status) && !hasNonActiveItems(order.items) && (
                            <ActionBtn variant="danger" onClick={() => openCancelDialog(order)}>
                              <XCircle className="w-3 h-3" /> Stornieren
                            </ActionBtn>
                          )}

                          {/* Retouren-Aktionen gehören zur einzelnen Retoure (pro Marke),
                              nicht zur Bestellung — siehe Retouren-Screen. */}
                        </div>
                        {statusError?.orderId === order.id && !statusConfirm && (
                          <p role="alert" className="text-[12px] text-[#8B1E3F] mt-2" style={{ fontFamily: 'var(--font-league-spartan)' }}>{statusError.message}</p>
                        )}

                        {(order.returns?.length ?? 0) > 0 && (
                          <div className="mt-3 pt-3 border-t border-[#E8E8E8]">
                            <p className="text-[12px] uppercase tracking-[0.06em] font-medium mb-1.5"
                              style={{ fontFamily: 'var(--font-league-spartan)', color: '#6B6B6B' }}>
                              Retouren
                            </p>
                            <div className="space-y-1">
                              {order.returns!.map(r => (
                                <p key={r.returnNumber} className="text-[12px]"
                                  style={{ fontFamily: 'var(--font-league-spartan)', color: '#2D2D2D' }}>
                                  <span style={{ color: '#370E4D' }}>{r.brandName}</span>
                                  {' — '}{r.status}
                                  <span style={{ color: '#6B6B6B' }}> · {r.returnNumber}</span>
                                </p>
                              ))}
                            </div>
                            <p className="text-[12px] mt-1.5" style={{ fontFamily: 'var(--font-league-spartan)', color: '#6B6B6B' }}>
                              Bearbeitung erfolgt je Retoure im Retouren-Bereich.
                            </p>
                          </div>
                        )}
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

      {statusConfirm && (
        <ActionDialog
          eyebrow={`Status ändern auf „${statusLabel(statusConfirm.status)}“`}
          orderLabel={statusConfirm.order.orderNumber ?? `#${String(statusConfirm.order.id).slice(0, 8).toUpperCase()}`}
          error={statusError?.orderId === statusConfirm.order.id ? statusError.message : null}
          submitLabel="Status ändern"
          busyLabel="Wird geändert…"
          submitting={acting === statusConfirm.order.id}
          submitColor="#370E4D"
          onSubmit={() => changeStatus(statusConfirm.order.id, statusConfirm.status)}
          onClose={() => { setStatusConfirm(null); setStatusError(null) }}
        >
          <p className="text-[13px] text-[#2D2D2D]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
            {STATUS_CONSEQUENCE[statusConfirm.status]}
          </p>
        </ActionDialog>
      )}

      {cancelOrderData?.showDialog && cancelOrderData.order && (
        <CancelModal
          order={cancelOrderData.order}
          onClose={closeCancelDialog}
          onCancelled={(updated) => {
            setOrders(prev => prev.map(o => o.id === updated.id ? mergeOrderUpdate(o, updated) : o))
            closeCancelDialog()
          }}
        />
      )}

      {itemCancelTarget && (
        <ItemCancelModal
          order={itemCancelTarget}
          itemIds={selectedItemIds}
          onClose={() => setItemCancelTarget(null)}
          onSuccess={(updated) => {
            setOrders(prev => prev.map(o => o.id === updated.id ? mergeOrderUpdate(o, updated) : o))
            setSelectedItemIds([])
            setItemCancelTarget(null)
          }}
          onOrderRefreshed={(fresh) => {
            setOrders(prev => prev.map(o => o.id === fresh.id ? mergeOrderUpdate(o, fresh) : o))
          }}
        />
      )}

      {reconcileTarget && (
        <ReconcileModal
          order={reconcileTarget.order}
          item={reconcileTarget.item}
          onClose={() => setReconcileTarget(null)}
          onResolved={(updated) => {
            setOrders(prev => prev.map(o => o.id === updated.id ? mergeOrderUpdate(o, updated) : o))
            setReconcileTarget(null)
          }}
          onOrderRefreshed={(fresh) => {
            setOrders(prev => prev.map(o => o.id === fresh.id ? mergeOrderUpdate(o, fresh) : o))
          }}
        />
      )}
    </div>
  )
}
