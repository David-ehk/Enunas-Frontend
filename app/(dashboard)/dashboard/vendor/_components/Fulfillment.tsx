'use client'

import { useState, useEffect, useCallback } from 'react'
import { brandApi } from '@/lib/api/modules/brandApi'
import type { ApiOrder, ApiOrderItem, ApiBrandPartner } from '@/types/api'
import { ownShipment, brandOrderStatus, isReturnStatus, fulfilmentTab } from '@/lib/brandRevenue'
import {
  brandShipped, openWithdrawnItems, goesIntoParcel, canShipNormally, isReadyToShip, withdrawnItemLabel, notShippedBadge, itemReturnStatus,
} from '@/lib/brandWithdrawal'
import { FetchError } from '@/lib/api/fetcher'
import { withdrawalCopy } from '@/lib/withdrawalCopy'
import { describeOrderItem } from '@/lib/orderItemDisplay'
import { mergeOrderUpdate } from '@/lib/mergeOrderUpdate'
import OrderItemThumb from '@/components/ui/OrderItemThumb'
import { CARRIERS as TRACKED_CARRIERS, trackingUrl as carrierTrackingUrl } from '@/lib/carrierTracking'
import {
  StatusBadge, ItemCancellationBadge, ActionDialog, SectionCard, EmptyState, Loader,
  TH, TD, TableRow, FilterBar, KPIGrid, KPICell, PageHeader, SearchInput, fmt, fmtEur,
} from '../../admin/_components/shared'
import {
  Truck, AlertTriangle, X, Check,
  ChevronDown, ChevronUp, ExternalLink, RefreshCw,
} from 'lucide-react'
import { shippingAddressLines } from '@/lib/orderAddress'

// ─── Constants ───────────────────────────────────────────────────────────────
// 'Other' is a real option here (a brand can ship with a carrier we don't deep-link), which the
// canonical carrier list in lib/carrierTracking.ts deliberately excludes.
const CARRIERS = [...TRACKED_CARRIERS, 'Other'] as const
type Carrier = typeof CARRIERS[number]

const STATUS_TABS = [
  { id: 'ALL',              label: 'Alle' },
  { id: 'PAID',             label: 'Versandbereit' },
  { id: 'SHIPPED',          label: 'Versandt' },
  { id: 'DELIVERED',        label: 'Geliefert' },
  { id: 'RETURN',           label: 'Rückgabe' },
]

function trackingUrl(carrier: Carrier, trackingNumber: string): string {
  return carrier === 'Other' ? '' : carrierTrackingUrl(carrier, trackingNumber)
}

// ─── Per-brand fulfilment state ──────────────────────────────────────────────
// `ownShipment` / `brandOrderStatus` live in lib/brandRevenue so the Übersicht tiles read the
// same per-brand status this view does — `/brand/orders` still leaks the GLOBAL `order.status`,
// which flips to PARTIALLY_SHIPPED as soon as ANY one brand ships, and a check keyed on
// `order.status === 'PAID'` would silently drop the brands that still owe a parcel.

// ─── Shared styles ────────────────────────────────────────────────────────────
const INPUT = 'w-full text-[14px] border border-[#E8E8E8] bg-white rounded-none px-3.5 py-2.5 focus:outline-none focus:border-[#370E4D]/50 focus:ring-2 focus:ring-[#370E4D]/8 transition-all duration-200 placeholder:text-[#767676]'
const LABEL = 'block text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] font-medium mb-1.5'
const BTN_PRIMARY = 'flex items-center gap-2 h-9 px-5 rounded-none text-[13px] font-medium text-white transition-all duration-200 disabled:opacity-40'
const BTN_GHOST = 'flex items-center gap-2 h-9 px-4 rounded-none text-[13px] text-[#6B6B6B] border border-[#E8E8E8] hover:bg-[#F5F5F0] transition-all duration-200'
const BTN_ROW = 'flex items-center justify-center gap-1.5 h-7 px-3 rounded-none text-[12px] font-medium whitespace-nowrap transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#370E4D]'

function WithdrawnBadge({ label }: { label: string }) {
  return (
    <span className="inline-block text-[12px] uppercase tracking-[0.06em] px-1.5 py-0.5 rounded border bg-[#8B1E3F]/6 text-[#8B1E3F] border-[#8B1E3F]/25">
      {label}
    </span>
  )
}

// ─── Ship Order Modal ─────────────────────────────────────────────────────────
function ShipModal({
  order,
  withdrawnItemsShipped,
  onClose,
  onShipped,
  onConflict,
}: {
  order: ApiOrder
  withdrawnItemsShipped: boolean
  onClose: () => void
  onShipped: (updated: ApiOrder) => void
  onConflict: (message: string) => void
}) {
  const [carrier, setCarrier]           = useState<Carrier>('DHL')
  const [trackingNumber, setTracking]   = useState('')
  const [estimatedDelivery, setEta]     = useState('')
  const [submitting, setSubmitting]     = useState(false)
  const [err, setErr]                   = useState<string | null>(null)
  const parcel = (order.items ?? []).filter(goesIntoParcel)

  const close = submitting ? () => {} : onClose

  async function submit() {
    if (!trackingNumber.trim()) { setErr('Tracking-Nummer ist erforderlich.'); return }
    setSubmitting(true); setErr(null)
    try {
      // Backend ShipmentConfirmationDto kennt kein estimatedDelivery — ETA geht als note mit
      const updated = await brandApi.orders.ship(order.id, {
        carrier,
        trackingNumber: trackingNumber.trim(),
        note: estimatedDelivery ? `Voraussichtliche Lieferung: ${estimatedDelivery}` : undefined,
        ...(withdrawnItemsShipped && { withdrawnItemsShipped: true }),
      })
      onShipped(updated)
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Versand konnte nicht bestätigt werden.'
      if (e instanceof FetchError && e.status === 409) { onConflict(msg); return }
      setErr(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const url = trackingNumber ? trackingUrl(carrier, trackingNumber) : ''

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" onClick={close} />
      <div className="relative bg-white rounded-none shadow-[0_24px_48px_rgba(0,0,0,0.18)] w-full max-w-md mx-4 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#F0F0EB]" style={{ background: '#FAFAF8' }}>
          <div className="flex items-center gap-3">
            <div>
              <p className="text-[12px] uppercase tracking-[0.06em] font-medium text-[#6B6B6B] mb-1"
                style={{ fontFamily: 'var(--font-league-spartan)' }}>
                Versand bestätigen
              </p>
              <p className="text-[#0A0A0A] leading-none"
                style={{ fontFamily: 'var(--font-cormorant)', fontSize: 20, fontWeight: 300 }}>
                {order.orderNumber ?? `#${String(order.id).slice(0, 8).toUpperCase()}`}
              </p>
            </div>
          </div>
          <button onClick={close} className="p-2 rounded-none text-[#6B6B6B] hover:text-[#0A0A0A] hover:bg-[#F0F0EB] transition-all duration-200">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Order summary */}
        <div className="px-6 py-4 bg-[#F5F5F0] border-b border-[#E8E8E8]">
          <p className="text-[12px] uppercase tracking-[0.1em] text-[#6B6B6B] mb-2" style={{ fontFamily: 'var(--font-league-spartan)' }}>
            Bestellte Artikel
          </p>
          <div className="space-y-1 max-h-40 overflow-y-auto">
            {(withdrawnItemsShipped ? parcel : parcel.slice(0, 3)).map((item: ApiOrderItem) => {
              const d = describeOrderItem(item)
              return (
                <div key={item.id} className="flex items-center justify-between text-[13px]">
                  <span className="text-[#2D2D2D]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                    {d.label} {d.variant ? `(${d.variant})` : ''} × {item.quantity}
                    {withdrawnItemsShipped && item.withdrawn && <span className="ml-2"><WithdrawnBadge label={withdrawalCopy.brand.badge.open} /></span>}
                  </span>
                  <span className="font-medium text-[#0A0A0A]">{fmtEur(d.lineTotal ?? 0)}</span>
                </div>
              )
            })}
            {!withdrawnItemsShipped && parcel.length > 3 && (
              <p className="text-[12px] text-[#6B6B6B]">+{parcel.length - 3} weitere Artikel</p>
            )}
          </div>
          {order.shippingAddress && (
            <div className="mt-3 pt-3 border-t border-[#E0E0DB]">
              <p className="text-[12px] uppercase tracking-[0.1em] text-[#6B6B6B] mb-1" style={{ fontFamily: 'var(--font-league-spartan)' }}>Lieferadresse</p>
              <p className="text-[13px] text-[#2D2D2D]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                {shippingAddressLines(order.shippingAddress).map((line, i) => <span key={i}>{line}<br /></span>)}
                {order.shippingAddress.country}
              </p>
            </div>
          )}
        </div>

        {/* Form */}
        <div className="px-6 py-5 space-y-4">
          {/* Carrier */}
          <div>
            <label className={LABEL} style={{ fontFamily: 'var(--font-league-spartan)' }}>Versanddienstleister *</label>
            <div className="flex flex-wrap gap-1.5">
              {CARRIERS.map(c => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCarrier(c)}
                  className="px-3.5 py-2 rounded-none border text-[13px] font-medium transition-all duration-150"
                  style={{
                    fontFamily: 'var(--font-league-spartan)',
                    background: carrier === c ? '#370E4D' : '#fff',
                    color: carrier === c ? '#fff' : '#6B6B6B',
                    borderColor: carrier === c ? '#370E4D' : '#E8E8E8',
                  }}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          {/* Tracking number */}
          <div>
            <label className={LABEL} style={{ fontFamily: 'var(--font-league-spartan)' }}>Tracking-Nummer *</label>
            <input
              type="text"
              className={INPUT}
              value={trackingNumber}
              onChange={e => setTracking(e.target.value)}
              placeholder="z.B. 1Z999AA10123456784"
              style={{ fontFamily: 'monospace' }}
            />
            {url && (
              <a href={url} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1 mt-1.5 text-[12px] text-[#370E4D] hover:underline"
                style={{ fontFamily: 'var(--font-league-spartan)' }}>
                <ExternalLink className="w-3 h-3" /> Tracking-Link testen
              </a>
            )}
          </div>

          {/* ETA */}
          <div>
            <label className={LABEL} style={{ fontFamily: 'var(--font-league-spartan)' }}>Voraussichtliche Lieferung (optional, als Notiz)</label>
            <input
              type="date"
              className={INPUT}
              value={estimatedDelivery}
              onChange={e => setEta(e.target.value)}
              min={new Date().toISOString().split('T')[0]}
              style={{ fontFamily: 'var(--font-league-spartan)' }}
            />
          </div>

          {err && (
            <p className="text-[12px] text-[#8B1E3F]" style={{ fontFamily: 'var(--font-league-spartan)' }}>{err}</p>
          )}

          <div className="flex items-center gap-3 pt-1">
            <button
              onClick={submit}
              disabled={submitting || !trackingNumber.trim()}
              className={BTN_PRIMARY}
              style={{ background: '#370E4D', fontFamily: 'var(--font-league-spartan)', flex: 1, justifyContent: 'center' }}
            >
              <Truck className="w-3.5 h-3.5" />
              {submitting ? 'Wird versendet…' : 'Versand bestätigen'}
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

// ─── "Nicht versendet" confirmation ───────────────────────────────────────────
function NotShippedDialog({
  order,
  items,
  onClose,
  onConfirmed,
  onConflict,
}: {
  order: ApiOrder
  items: ApiOrderItem[]
  onClose: () => void
  onConfirmed: (updated: ApiOrder) => void
  onConflict: (message: string) => void
}) {
  const [submitting, setSubmitting] = useState(false)
  const [err, setErr]               = useState<string | null>(null)

  async function submit() {
    setSubmitting(true); setErr(null)
    try {
      onConfirmed(await brandApi.orders.confirmNotShipped(order.id))
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Deine Antwort konnte nicht gespeichert werden.'
      if (e instanceof FetchError && e.status === 409) { onConflict(msg); return }
      setErr(msg)
    } finally { setSubmitting(false) }
  }

  return (
    <ActionDialog
      eyebrow="Nicht versendet"
      orderLabel={order.orderNumber ?? `#${String(order.id).slice(0, 8).toUpperCase()}`}
      error={err}
      submitLabel="Nicht versendet bestätigen"
      busyLabel="Wird gespeichert…"
      submitting={submitting}
      submitColor="#370E4D"
      onSubmit={submit}
      onClose={onClose}
    >
      <p className="text-[13px] text-[#2D2D2D]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
        {withdrawalCopy.brand.confirmNotShipped}
      </p>
      <ul className="space-y-1 text-[13px] text-[#0A0A0A]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
        {items.map(item => {
          const d = describeOrderItem(item)
          return <li key={item.id}>{d.label} {d.variant ? `(${d.variant})` : ''} × {item.quantity}</li>
        })}
      </ul>
    </ActionDialog>
  )
}

// ─── Problem Modal ────────────────────────────────────────────────────────────
function ProblemModal({
  order,
  onClose,
  onReported,
}: {
  order: ApiOrder
  onClose: () => void
  onReported: (updated: ApiOrder) => void
}) {
  const [description, setDescription] = useState('')
  const [submitting, setSubmitting]   = useState(false)
  const [err, setErr]                 = useState<string | null>(null)

  const close = submitting ? () => {} : onClose

  async function submit() {
    if (!description.trim()) { setErr('Beschreibung ist erforderlich.'); return }
    setSubmitting(true); setErr(null)
    try {
      onReported(await brandApi.orders.problem(order.id, description.trim()))
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Problem konnte nicht gemeldet werden.'
      setErr(msg)
    } finally { setSubmitting(false) }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" onClick={close} />
      <div className="relative bg-white rounded-none shadow-[0_24px_48px_rgba(0,0,0,0.18)] w-full max-w-md mx-4 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#F0F0EB]" style={{ background: '#FAFAF8' }}>
          <div className="flex items-center gap-3">
            <div>
              <p className="text-[12px] uppercase tracking-[0.06em] font-medium text-[#6B6B6B] mb-1"
                style={{ fontFamily: 'var(--font-league-spartan)' }}>
                Problem melden
              </p>
              <p className="text-[#0A0A0A] leading-none"
                style={{ fontFamily: 'var(--font-cormorant)', fontSize: 20, fontWeight: 300 }}>
                {order.orderNumber ?? `#${String(order.id).slice(0, 8).toUpperCase()}`}
              </p>
            </div>
          </div>
          <button onClick={close} className="p-2 rounded-none text-[#6B6B6B] hover:text-[#0A0A0A] hover:bg-[#F0F0EB] transition-all duration-200">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          <p className="text-[13px] text-[#6B6B6B]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
            Beschreibe das Versandproblem so detailliert wie möglich. Das Enunas-Team wird sich darum kümmern.
          </p>
          <div>
            <label className={LABEL} style={{ fontFamily: 'var(--font-league-spartan)' }}>Beschreibung *</label>
            <textarea
              rows={4}
              className={INPUT}
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="z.B. Paket wurde beschädigt zurückgeschickt, Adresse war nicht korrekt…"
              style={{ fontFamily: 'var(--font-league-spartan)', resize: 'vertical' }}
            />
          </div>

          {err && <p className="text-[12px] text-[#8B1E3F]" style={{ fontFamily: 'var(--font-league-spartan)' }}>{err}</p>}

          <div className="flex items-center gap-3 pt-1">
            <button
              onClick={submit}
              disabled={submitting || !description.trim()}
              className={BTN_PRIMARY}
              style={{ background: '#7A5C1E', fontFamily: 'var(--font-league-spartan)', flex: 1, justifyContent: 'center' }}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              {submitting ? 'Wird gemeldet…' : 'Problem melden'}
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

type OrderAction = 'ship' | 'alreadyShipped' | 'notShipped' | 'problem'

// ─── Order row ────────────────────────────────────────────────────────────────
function OrderRow({
  order,
  brandId,
  onAction,
}: {
  order: ApiOrder
  brandId: string | null
  onAction: (action: OrderAction, order: ApiOrder) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const mine       = ownShipment(order, brandId)
  const status     = brandOrderStatus(order, brandId)
  const isShipped  = status === 'SHIPPED'
  const hasOpenWithdrawal = openWithdrawnItems(order, brandId).length > 0
  const rowBadge = hasOpenWithdrawal ? withdrawalCopy.brand.badge.open : notShippedBadge(order, brandId)
  const trackingNumber = mine?.trackingNumber ?? order.trackingNumber ?? null
  // Build the link from THIS brand's own shipment carrier — never assume DHL. Legacy orders with
  // only the order scalar and no per-brand carrier fall back to DHL, the previous behaviour.
  const trackingCarrier = (mine?.carrier ?? 'DHL') as Carrier
  const trackingHref = trackingNumber ? trackingUrl(trackingCarrier, trackingNumber) || null : null

  return (
    <>
      <TableRow key={order.id} className="max-md:flex max-md:flex-wrap max-md:items-center max-md:justify-between">
        <TD>
          <div className="flex items-center gap-2">
            <span className="font-mono font-semibold text-[13px] text-[#0A0A0A]">
              {order.orderNumber ?? `#${String(order.id).slice(0, 8).toUpperCase()}`}
            </span>
          </div>
        </TD>
        <TD className="max-md:order-2 max-md:w-full max-md:pt-0 max-md:pl-4">
          <div className="flex items-center gap-2.5 md:max-w-[240px]">
            <div className="flex items-center gap-1 shrink-0">
              {(order.items ?? []).slice(0, 3).map(i => (
                <OrderItemThumb key={i.id} src={i.imageUrl} alt={i.productName ?? i.name ?? ''} width={26} />
              ))}
            </div>
            <div className="text-[13px] text-[#6B6B6B] min-w-0" style={{ fontFamily: 'var(--font-league-spartan)' }}>
              {(order.items ?? []).slice(0, 2).map(i => i.productName ?? i.name).filter(Boolean).join(', ') || '—'}
              {(order.items ?? []).length > 2 && (
                <span className="text-[#6B6B6B]"> +{order.items.length - 2}</span>
              )}
            </div>
          </div>
        </TD>
        {/* `/brand/orders` scopes items, totals and shipments[] to the requesting brand, so
            `order.total` is already this brand's share. Only the top-level `order.status`
            still leaks the global value — hence `brandOrderStatus()` for the badge. */}
        <TD className="font-semibold text-[#0A0A0A]">{fmtEur(order.total ?? order.totalAmount)}</TD>
        <TD className="text-[#6B6B6B] max-md:hidden">{fmt(order.createdAt)}</TD>
        <TD className="max-md:order-3 max-md:pt-0">
          <StatusBadge status={status} />
          {rowBadge && <div className="mt-1"><WithdrawnBadge label={rowBadge} /></div>}
          {mine?.status === 'PROBLEM' && isReadyToShip(order, brandId) && (
            <p className="mt-1 text-[12px] text-[#7A5C1E]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
              Problem gemeldet. Du kannst trotzdem versenden.
            </p>
          )}
        </TD>
        <TD className="max-md:order-3 max-md:pt-0">
          <div className="flex items-center gap-1">
            {hasOpenWithdrawal && (
              <div className="flex flex-col sm:flex-row gap-1">
                <button
                  onClick={() => onAction('notShipped', order)}
                  className={`${BTN_ROW} text-white`}
                  style={{ background: '#370E4D', fontFamily: 'var(--font-league-spartan)' }}
                >
                  Nicht versendet
                </button>
                <button
                  onClick={() => onAction('alreadyShipped', order)}
                  className={`${BTN_ROW} border border-[#370E4D] text-[#370E4D] hover:bg-[#F5F5F0]`}
                  style={{ fontFamily: 'var(--font-league-spartan)' }}
                >
                  Schon versendet
                </button>
              </div>
            )}
            {canShipNormally(order, brandId) && (
              <button
                onClick={() => onAction('ship', order)}
                className="flex items-center gap-1.5 h-7 px-3 rounded-none text-[12px] font-medium text-white transition-all duration-150"
                style={{ background: '#370E4D', fontFamily: 'var(--font-league-spartan)' }}
              >
                <Truck className="w-3 h-3" /> Versenden
              </button>
            )}
            {isShipped && trackingHref && (
              <a
                href={trackingHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 h-7 px-3 rounded-none text-[12px] font-medium border border-[#E8E8E8] text-[#370E4D] hover:bg-[#F5F5F0] transition-all duration-150"
                style={{ fontFamily: 'var(--font-league-spartan)' }}
              >
                <ExternalLink className="w-3 h-3" /> Tracking
              </a>
            )}
            {isReadyToShip(order, brandId) && (
              <button
                onClick={() => onAction('problem', order)}
                className="h-7 w-7 rounded-none border border-[#E8E8E8] flex items-center justify-center text-[#6B6B6B] hover:border-[#7A5C1E]/25 hover:text-[#7A5C1E] hover:bg-[#7A5C1E]/8 transition-all duration-150"
                title="Problem melden"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={() => setExpanded(e => !e)}
              className="h-7 w-7 rounded-none border border-[#E8E8E8] flex items-center justify-center text-[#6B6B6B] hover:text-[#6B6B6B] transition-all duration-150"
            >
              {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </TD>
      </TableRow>

      {expanded && (
        <tr className="bg-[#FAFAF8] max-md:block">
          <td colSpan={6} className="max-md:block px-4 md:px-6 py-4 border-b border-[#F5F5F0]">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              {/* Items */}
              <div>
                <p className="text-[12px] uppercase tracking-[0.1em] text-[#6B6B6B] mb-2" style={{ fontFamily: 'var(--font-league-spartan)' }}>Artikel</p>
                <div className="space-y-2">
                  {(order.items ?? []).map(item => {
                    const shipped = brandShipped(order, brandId)
                    const withdrawnLabel = withdrawnItemLabel(item, shipped, itemReturnStatus(order, item.id))
                    // Struck through: everything that must not go into a parcel any more.
                    const active = goesIntoParcel(item) && (shipped || !item.withdrawn)
                    const d = describeOrderItem(item)
                    return (
                      <div key={item.id} className="flex items-center gap-2.5 text-[13px]">
                        <OrderItemThumb src={item.imageUrl} alt={d.label} width={30} />
                        <span className={`flex-1 min-w-0 ${active ? 'text-[#2D2D2D]' : 'text-[#6B6B6B] line-through'}`} style={{ fontFamily: 'var(--font-league-spartan)' }}>
                          {d.label}
                          {d.size ? <span className="text-[#6B6B6B]"> — {d.size}</span> : null}
                          {d.color ? <span className="text-[#6B6B6B]"> / {d.color}</span> : null}
                          <span className="text-[#6B6B6B]"> × {item.quantity}</span>
                        </span>
                        <span className="shrink-0">
                          {withdrawnLabel
                            ? <WithdrawnBadge label={withdrawnLabel} />
                            : <ItemCancellationBadge item={item} variant="do-not-ship" />}
                        </span>
                        <span className="font-medium text-[#0A0A0A] tabular-nums shrink-0">{fmtEur(d.lineTotal ?? 0)}</span>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Shipping address */}
              <div>
                <p className="text-[12px] uppercase tracking-[0.1em] text-[#6B6B6B] mb-2" style={{ fontFamily: 'var(--font-league-spartan)' }}>Lieferadresse</p>
                {order.shippingAddress ? (
                  <div className="text-[13px] text-[#2D2D2D] space-y-0.5" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                    {shippingAddressLines(order.shippingAddress).map((line, i) => (
                      <p key={i} className={i === 0 ? 'font-medium' : undefined}>{line}</p>
                    ))}
                    <p className="text-[#6B6B6B]">{order.shippingAddress.country}</p>
                  </div>
                ) : (
                  <p className="text-[13px] text-[#6B6B6B]">—</p>
                )}
              </div>

              {/* Tracking */}
              <div>
                <p className="text-[12px] uppercase tracking-[0.1em] text-[#6B6B6B] mb-2" style={{ fontFamily: 'var(--font-league-spartan)' }}>Sendungsverfolgung</p>
                {trackingNumber ? (
                  <div className="space-y-1">
                    <p className="font-mono text-[13px] font-semibold text-[#0A0A0A]">{trackingNumber}</p>
                    {trackingHref && (
                      <a href={trackingHref} target="_blank" rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[12px] text-[#370E4D] hover:underline"
                        style={{ fontFamily: 'var(--font-league-spartan)' }}>
                        <ExternalLink className="w-3 h-3" /> Tracking öffnen
                      </a>
                    )}
                  </div>
                ) : (
                  <p className="text-[13px] text-[#6B6B6B]">Noch nicht versandt</p>
                )}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  )
}

// ─── Stats bar ────────────────────────────────────────────────────────────────
function StatsRow({ orders, brandId }: { orders: ApiOrder[]; brandId: string | null }) {
  // Count by THIS brand's effective status, so a multi-brand order that is globally
  // PARTIALLY_SHIPPED still lands under "Versandbereit" for a brand that has not shipped.
  const paid      = orders.filter(o => isReadyToShip(o, brandId)).length
  const shipped   = orders.filter(o => brandOrderStatus(o, brandId) === 'SHIPPED').length
  const delivered = orders.filter(o => brandOrderStatus(o, brandId) === 'DELIVERED').length
  const returned  = orders.filter(o => isReturnStatus(brandOrderStatus(o, brandId))).length

  const cells = [
    { label: 'Versandbereit', value: paid,      accent: true },
    { label: 'Versandt',      value: shipped,   accent: false },
    { label: 'Geliefert',     value: delivered, accent: false },
    { label: 'Rückgaben',     value: returned,  accent: false },
  ]

  return (
    <KPIGrid>
      {cells.map(({ label, value, accent }) => <KPICell key={label} label={label} value={value} accent={accent} />)}
    </KPIGrid>
  )
}

// ─── Main Fulfillment component ───────────────────────────────────────────────
export default function Fulfillment({ initialSearch = '' }: { initialSearch?: string }) {
  const [orders, setOrders]         = useState<ApiOrder[]>([])
  const [loading, setLoading]       = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [filter, setFilter]         = useState('ALL')
  const [search, setSearch]         = useState(initialSearch)
  const [dialog, setDialog]         = useState<{ action: OrderAction; order: ApiOrder } | null>(null)
  const [toast, setToast]           = useState<{ message: string; error: boolean } | null>(null)
  // `/brand/orders` returns the GLOBAL order status; this brand's own progress lives in
  // `order.shipments[]`. We need the brand id to read the right row off a shared order.
  const [brand, setBrand]           = useState<ApiBrandPartner | null>(null)
  const myBrandId = brand ? String(brand.id) : null

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    else setRefreshing(true)
    try {
      const [data, b] = await Promise.all([
        brandApi.orders.getAll(),
        brandApi.getMe().catch(() => null),
      ])
      setOrders(data)
      if (b) setBrand(b)
    } catch {
      setOrders([])
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  // Initial data load on mount; load() is also invoked to refresh after actions.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load() }, [load])

  // One timer per message: a new message cancels the timer of the one before it.
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), toast.error ? 6000 : 3000)
    return () => clearTimeout(timer)
  }, [toast])

  function showToast(message: string, error = false) {
    setToast({ message, error })
  }

  // Closes only the dialog this handler was made for. A saving dialog cannot be closed, but the row
  // buttons behind it stay reachable by keyboard and can replace it before the answer arrives.
  function closeDialog() {
    setDialog(current => current === dialog ? null : current)
  }

  // 409: the order changed underneath. Drop the stale dialog and show what the server says.
  function handleConflict(message: string) {
    closeDialog()
    showToast(message, true)
    load(true)
  }

  function handleUpdated(updated: ApiOrder, message: string) {
    setOrders(prev => prev.map(o => o.id === updated.id ? mergeOrderUpdate(o, updated) : o))
    closeDialog()
    showToast(message)
  }

  const q = search.toLowerCase()
  // A complete order number means that order: EN-10 is not a search for EN-100.
  const exact = orders.filter(o => (o.orderNumber ?? String(o.id)).toLowerCase() === q)
  const filtered = (exact.length > 0 ? exact : orders).filter(o => {
    const matchStatus = filter === 'ALL'
      || (filter === 'PAID' ? isReadyToShip(o, myBrandId) : fulfilmentTab(brandOrderStatus(o, myBrandId)) === filter)
    const matchSearch = !q
      || String(o.orderNumber ?? '').toLowerCase().includes(q)
      || String(o.id).toLowerCase().includes(q)
      || (o.items ?? []).some(i => (i.productName ?? i.name ?? '').toLowerCase().includes(q))
      || (o.shippingAddress?.city?.toLowerCase().includes(q) ?? false)
    return matchStatus && matchSearch
  })

  const sortedFiltered = [...filtered].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  )

  if (loading) return <Loader />

  const readyToShip = orders.filter(o => isReadyToShip(o, myBrandId)).length

  return (
    <div className="space-y-6">
      <PageHeader title="Bestellungen" sub="Bezahlte Bestellungen versenden und den Versand verfolgen." />

      {/* Stats */}
      <StatsRow orders={orders} brandId={myBrandId} />

      {/* Ready-to-ship highlight */}
      {readyToShip > 0 && filter !== 'PAID' && (
        <button
          type="button"
          onClick={() => setFilter('PAID')}
          className="w-full flex flex-wrap items-center gap-x-4 gap-y-2 px-4 sm:px-6 py-4 text-left bg-white border border-[#370E4D]/25 hover:border-[#370E4D] transition-colors duration-200"
        >
          <Truck aria-hidden className="w-5 h-5 text-[#370E4D]" strokeWidth={1.5} />
          <span className="flex-1 min-w-[200px] text-[14px] text-[#0A0A0A]">
            <strong className="font-semibold">{readyToShip} Bestellung{readyToShip > 1 ? 'en warten' : ' wartet'} auf Versand</strong>
          </span>
          <span className="text-[14px] font-medium text-[#370E4D]">Anzeigen</span>
        </button>
      )}

      {/* Filters + search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterBar options={STATUS_TABS} value={filter} onChange={setFilter} />
        <div className="flex items-center gap-2">
          <div className="w-52">
            <SearchInput value={search} onChange={setSearch} placeholder="Bestell-Nr., Produkt, Stadt…" />
          </div>
          <button
            onClick={() => load(true)}
            disabled={refreshing}
            className="h-9 w-9 rounded-none border border-[#E8E8E8] flex items-center justify-center text-[#6B6B6B] hover:text-[#370E4D] hover:border-[#370E4D]/30 transition-all duration-150 bg-white"
            title="Aktualisieren"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Orders table */}
      <SectionCard
        title={filter === 'ALL' ? 'Alle Bestellungen' : STATUS_TABS.find(t => t.id === filter)?.label ?? 'Bestellungen'}
        count={sortedFiltered.length}
      >
        {sortedFiltered.length === 0 ? (
          <EmptyState message={search ? 'Keine Bestellungen gefunden.' : 'Keine Bestellungen in dieser Kategorie.'} />
        ) : (
          <table className="w-full max-md:block max-md:min-w-0!">
            <thead className="max-md:hidden">
              <tr>
                <TH>Bestellung</TH>
                <TH>Artikel</TH>
                <TH>Betrag</TH>
                <TH>Datum</TH>
                <TH>Status</TH>
                <TH>Aktionen</TH>
              </tr>
            </thead>
            <tbody className="max-md:block">
              {sortedFiltered.map(order => (
                <OrderRow
                  key={order.id}
                  order={order}
                  brandId={myBrandId}
                  onAction={(action, o) => setDialog({ action, order: o })}
                />
              ))}
            </tbody>
          </table>
        )}
      </SectionCard>

      {/* Carrier info */}
      <div className="border border-[#E8E8E8] bg-[#FAFAF8] px-5 py-4 rounded-none">
        <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] font-medium mb-3"
          style={{ fontFamily: 'var(--font-league-spartan)' }}>
          Unterstützte Versanddienstleister
        </p>
        <div className="flex items-center gap-2 flex-wrap">
          {CARRIERS.map(c => (
            <span key={c}
              className="text-[12px] font-medium text-[#6B6B6B] bg-white border border-[#E8E8E8] px-3 py-1.5 rounded-none"
              style={{ fontFamily: 'var(--font-league-spartan)' }}>
              {c}
            </span>
          ))}
        </div>
        <p className="text-[12px] text-[#767676] mt-2.5" style={{ fontFamily: 'var(--font-league-spartan)' }}>
          Weitere Anbieter auf Anfrage. Tracking-URLs werden automatisch generiert.
        </p>
      </div>

      {/* Modals */}
      {(dialog?.action === 'ship' || dialog?.action === 'alreadyShipped') && (
        <ShipModal
          key={dialog.order.id}
          order={dialog.order}
          withdrawnItemsShipped={dialog.action === 'alreadyShipped'}
          onClose={closeDialog}
          onShipped={updated => handleUpdated(updated, 'Versand erfolgreich bestätigt!')}
          onConflict={handleConflict}
        />
      )}
      {dialog?.action === 'notShipped' && (
        <NotShippedDialog
          key={dialog.order.id}
          order={dialog.order}
          items={openWithdrawnItems(dialog.order, myBrandId)}
          onClose={closeDialog}
          onConfirmed={updated => handleUpdated(updated, withdrawalCopy.brand.notShippedSaved)}
          onConflict={handleConflict}
        />
      )}
      {dialog?.action === 'problem' && (
        <ProblemModal
          key={dialog.order.id}
          order={dialog.order}
          onClose={closeDialog}
          onReported={updated => handleUpdated(updated, 'Problem wurde gemeldet. Unser Team kümmert sich darum.')}
        />
      )}

      {/* Toast */}
      {toast && (
        <div
          role={toast.error ? 'alert' : 'status'}
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-none border"
          style={{
            background: toast.error ? '#FBF3F5' : 'rgba(26,90,60,0.07)',
            borderColor: toast.error ? 'rgba(139,30,63,0.25)' : 'rgba(26,90,60,0.22)',
            color: toast.error ? '#8B1E3F' : '#1A5A3C',
            fontFamily: 'var(--font-league-spartan)',
            fontSize: 13,
            boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
          }}
        >
          {toast.error
            ? <AlertTriangle aria-hidden className="w-3.5 h-3.5 shrink-0" />
            : <Check className="w-3.5 h-3.5 shrink-0" />}
          {toast.message}
        </div>
      )}
    </div>
  )
}
