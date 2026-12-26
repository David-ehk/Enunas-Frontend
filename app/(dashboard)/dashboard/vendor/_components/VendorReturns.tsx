'use client'

import { useState } from 'react'
import { useVendorReturns } from '@/hooks/use-vendor-returns'
import { returnsApi, brandCanConfirmReceipt } from '@/lib/api/modules/returnsApi'
import { returnActionErrorMessage } from '@/lib/api/modules/adminReturnsApi'
import { FetchError } from '@/lib/api'
import type { ReturnWithOrder, ReturnStatus } from '@/types/api'
import OrderItemThumb from '@/components/ui/OrderItemThumb'
import ReturnTimeline from '@/components/ui/ReturnTimeline'
import {
  VPageHeader, VKPIGrid, VKPI, VCard,
  VStatus, fmtEur, fmt, Loader, EmptyState, Phase2Tile,
} from './vshared'
import { describeOrderItem } from '@/lib/orderItemDisplay'

const REASON_LABELS: Record<string, string> = {
  WRONG_SIZE:        'Falsche Größe',
  WRONG_COLOR:       'Falsche Farbe',
  DAMAGED:           'Beschädigt',
  DEFECTIVE:         'Defekt',
  WITHDRAWAL:        'Widerruf',
  NOT_AS_DESCRIBED:  'Nicht wie beschrieben',
  NO_LONGER_WANTED:  'Nicht mehr gewünscht',
  OTHER:             'Sonstiges',
}

const STATUS_META: Record<ReturnStatus, { label: string; tone: 'warn' | 'purple' | 'muted' }> = {
  REQUESTED: { label: 'Beantragt',   tone: 'warn'   },
  APPROVED:  { label: 'Genehmigt',   tone: 'purple' },
  RECEIVED:  { label: 'Eingegangen', tone: 'purple' },
  REFUNDED:  { label: 'Erstattet',   tone: 'muted'  },
}

// A status alone does not tell a brand what to do. Approval and refund sit with
// Enunas, so most states are genuinely "wait" — saying so explicitly is what
// stops the page reading as a to-do list the brand is failing to action.
const NEXT_STEP: Record<ReturnStatus, string | null> = {
  REQUESTED: 'Enunas prüft die Anfrage — für dich ist aktuell nichts zu tun.',
  APPROVED:  'Die Rücksendung geht an die gespeicherte Lieferadresse. Paket entgegennehmen, Zustand prüfen und dann „Ware erhalten" bestätigen.',
  RECEIVED:  'Wareneingang erfasst — Enunas veranlasst die Rückerstattung.',
  REFUNDED:  null,
}

function statusMeta(s: ReturnStatus) {
  return STATUS_META[s] ?? { label: String(s), tone: 'muted' as const }
}

function itemLabel(it: ReturnWithOrder['lines'][number]): string {
  const d = describeOrderItem(it)
  return d.variant ? `${d.label} — ${d.variant}` : d.label
}

function ReturnCard({ r, onConfirmReceipt, busy, error }: {
  r: ReturnWithOrder
  onConfirmReceipt: (r: ReturnWithOrder) => void
  busy: boolean
  error: string | null
}) {
  const { label, tone } = statusMeta(r.status)
  const hasLabel = Boolean(r.labelUrl || r.labelCarrier || r.labelTrackingNumber)
  const nextStep = NEXT_STEP[r.status] ?? null

  return (
    <div className="bg-white border border-[#E8E8E8]">
      <div className="px-6 pt-4 pb-3 border-b border-[#E8E8E8]">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <p className="text-[14px] font-medium" style={{ fontFamily: 'var(--font-league-spartan)', color: '#0A0A0A' }}>
              {r.returnNumber}
            </p>
            <p className="text-[12px] mt-0.5" style={{ fontFamily: 'var(--font-league-spartan)', color: '#6B6B6B' }}>
              {r.orderNumber ? `Bestellung ${r.orderNumber}` : r.orderId ? `Bestellung #${String(r.orderId).slice(0, 8).toUpperCase()}` : '—'}
              {r.requestedAt ? ` · ${fmt(r.requestedAt)}` : ''}
            </p>
          </div>
          <VStatus tone={tone}>{label}</VStatus>
        </div>
        <div className="mt-3 overflow-x-auto">
          <ReturnTimeline status={r.status} />
        </div>
      </div>

      {nextStep && (
        <div className="px-6 py-3 border-b border-[#E8E8E8]" style={{ background: '#FAFAF8' }}>
          <p className="text-[12px] uppercase tracking-[0.06em] font-medium mb-1"
            style={{ fontFamily: 'var(--font-league-spartan)', color: '#6B6B6B' }}>
            Nächster Schritt
          </p>
          <p className="text-[13px] leading-[1.6]" style={{ fontFamily: 'var(--font-league-spartan)', color: '#2D2D2D' }}>
            {nextStep}
          </p>
        </div>
      )}

      <div className="px-6 py-4 grid md:grid-cols-2 gap-6">
        <div>
          <p className="text-[12px] uppercase tracking-[0.06em] font-medium mb-2"
            style={{ fontFamily: 'var(--font-league-spartan)', color: '#6B6B6B' }}>
            Artikel
          </p>
          {r.lines.length === 0 ? (
            <p className="text-[13px]" style={{ fontFamily: 'var(--font-league-spartan)', color: '#767676' }}>—</p>
          ) : (
            <ul className="space-y-2">
              {r.lines.map((it) => (
                <li key={it.id} className="flex items-center gap-2.5 text-[13px]" style={{ fontFamily: 'var(--font-league-spartan)', color: '#2D2D2D' }}>
                  <OrderItemThumb src={it.imageUrl} alt={itemLabel(it)} width={30} />
                  <span>
                    {it.quantityReturned}× {itemLabel(it)}
                    {it.quantityReturned < it.quantity && (
                      <span style={{ color: '#6B6B6B' }}>{` (${it.quantityReturned} von ${it.quantity})`}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {brandCanConfirmReceipt(r) && (
            <div className="mt-4">
              <button
                onClick={() => onConfirmReceipt(r)}
                disabled={busy}
                className="h-9 px-4 text-[12px] font-medium uppercase tracking-[0.06em] text-white transition-colors duration-200 disabled:opacity-50"
                style={{ fontFamily: 'var(--font-league-spartan)', background: '#370E4D' }}
              >
                {busy ? 'Wird gespeichert…' : 'Ware erhalten'}
              </button>
              {error && (
                <p className="text-[12px] mt-2" style={{ fontFamily: 'var(--font-league-spartan)', color: '#8B1E3F' }}>{error}</p>
              )}
            </div>
          )}
          {r.reason && (
            <div className="mt-3 overflow-x-auto">
              <p className="text-[12px] uppercase tracking-[0.06em] font-medium mb-1"
                style={{ fontFamily: 'var(--font-league-spartan)', color: '#6B6B6B' }}>
                Grund
              </p>
              <p className="text-[13px]" style={{ fontFamily: 'var(--font-league-spartan)', color: '#2D2D2D' }}>
                {REASON_LABELS[String(r.reason)] ?? r.reason}
              </p>
              {r.description && (
                <p style={{ fontFamily: 'var(--font-cormorant)', fontStyle: 'italic', fontWeight: 300, fontSize: 13, color: '#6B6B6B', marginTop: 2 }}>
                  {r.description}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Frozen snapshot. Deliberately NOT the brand's live return address —
            this must keep showing what was current when the return was created. */}
        <div>
          <div className="flex items-baseline gap-2 mb-2">
            <p className="text-[12px] uppercase tracking-[0.06em] font-medium"
              style={{ fontFamily: 'var(--font-league-spartan)', color: '#6B6B6B' }}>
              Lieferadresse
            </p>
            <span className="text-[12px] uppercase tracking-[0.06em] px-1.5 py-0.5 border"
              style={{ fontFamily: 'var(--font-league-spartan)', color: '#6B6B6B', borderColor: '#E8E8E8', background: '#FAFAF8' }}>
              Snapshot · schreibgeschützt
            </span>
          </div>
          {r.shipToAddress ? (
            <p className="text-[13px] whitespace-pre-line leading-[1.6]"
              style={{ fontFamily: 'var(--font-league-spartan)', color: '#2D2D2D' }}>
              {r.shipToAddress}
            </p>
          ) : (
            <p className="text-[13px]" style={{ fontFamily: 'var(--font-league-spartan)', color: '#767676' }}>
              Keine Adresse übermittelt.
            </p>
          )}
          <p className="text-[12px] mt-2 leading-[1.6]" style={{ fontFamily: 'var(--font-league-spartan)', color: '#6B6B6B' }}>
            Eingefroren bei Erstellung der Retoure. Änderungen an deiner Retourenadresse
            wirken sich nur auf neue Retouren aus.
          </p>

          <div className="mt-4 pt-4 border-t border-[#E8E8E8]">
            <p className="text-[12px] uppercase tracking-[0.06em] font-medium mb-2"
              style={{ fontFamily: 'var(--font-league-spartan)', color: '#6B6B6B' }}>
              Sendung des Kunden
            </p>
            {r.customerTrackingNumber ? (
              <div className="space-y-0.5 text-[13px]" style={{ fontFamily: 'var(--font-league-spartan)', color: '#2D2D2D' }}>
                {r.customerCarrier && <p>Versanddienst: {r.customerCarrier}</p>}
                <p>Sendungsnummer: <span className="font-mono">{r.customerTrackingNumber}</span></p>
              </div>
            ) : (
              <p className="text-[13px]" style={{ fontFamily: 'var(--font-league-spartan)', color: '#767676' }}>
                Noch keine Sendungsnummer angegeben.
              </p>
            )}
          </div>

          <div className="mt-4 pt-4 border-t border-[#E8E8E8]">
            <p className="text-[12px] uppercase tracking-[0.06em] font-medium mb-2"
              style={{ fontFamily: 'var(--font-league-spartan)', color: '#6B6B6B' }}>
              Retourenlabel
            </p>
            {hasLabel ? (
              <div className="space-y-0.5 text-[13px]" style={{ fontFamily: 'var(--font-league-spartan)', color: '#2D2D2D' }}>
                <p style={{ color: '#1A5A3C' }}>Label hochgeladen</p>
                {r.labelCarrier && <p>Versanddienst: {r.labelCarrier}</p>}
                {r.labelTrackingNumber && <p>Sendungsnummer: {r.labelTrackingNumber}</p>}
              </div>
            ) : (
              <Phase2Tile label="Label-Upload" />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default function VendorReturns() {
  const { returns, loading, error, reload } = useVendorReturns()
  const [busy, setBusy] = useState<string | null>(null)
  const [actionErrors, setActionErrors] = useState<Record<string, string>>({})

  async function confirmReceipt(r: ReturnWithOrder) {
    setBusy(r.returnNumber)
    setActionErrors(e => ({ ...e, [r.returnNumber]: '' }))
    try {
      await returnsApi.confirmReceived(r.returnNumber)
      reload()
    } catch (err) {
      setActionErrors(e => ({
        ...e,
        [r.returnNumber]: err instanceof FetchError
          ? returnActionErrorMessage(err.status, err.message)
          : 'Wareneingang konnte nicht gespeichert werden.',
      }))
    } finally {
      setBusy(null)
    }
  }

  if (loading) return <Loader />

  const open     = returns.filter(r => r.status === 'REQUESTED' || r.status === 'APPROVED')
  const refunded = returns.filter(r => r.status === 'REFUNDED')
  const refundedValue = refunded.reduce((s, r) => s + (r.refundAmount ?? 0), 0)

  return (
    <div className="space-y-4">
      <VPageHeader
       
        title="Retouren"
        sub="Jede Retoure gehört zu deiner Marke und hat ihren eigenen Ablauf."
      />

      <VKPIGrid cols={4}>
        <VKPI label="Retouren"         value={returns.length}       delta="gesamt"        deltaTone="muted" />
        <VKPI label="Offen"            value={open.length}          delta="in Bearbeitung" deltaTone="muted" />
        <VKPI label="Rückerstattungen" value={fmtEur(refundedValue)} delta="abgeschlossen" deltaTone="muted" />
        <Phase2Tile label="Retourenquote" />
      </VKPIGrid>

      {error && (
        <div className="bg-white border px-6 py-4" style={{ borderColor: '#FDBA74', background: '#FFF7ED' }}>
          <p className="text-[13px]" style={{ fontFamily: 'var(--font-league-spartan)', color: '#9A3412' }}>{error}</p>
        </div>
      )}


      {returns.length === 0 ? (
        <VCard eyebrow="Retouren-Auflistung" title="Rückgaben" flush>
          <EmptyState message="Keine Retouren vorhanden." />
        </VCard>
      ) : (
        <div className="space-y-3">
          {returns.map(r => (
            <ReturnCard
              key={r.returnNumber}
              r={r}
              onConfirmReceipt={confirmReceipt}
              busy={busy === r.returnNumber}
              error={actionErrors[r.returnNumber] || null}
            />
          ))}
        </div>
      )}
    </div>
  )
}

/* ─── Phase-2/3-Referenz: ursprüngliche Implementierung ──────────────────────
   Retourenquote und Wieder-eingelagert-Rate brauchen eine dedizierte Returns-
   Quelle (Zeitreihendaten) — z. B. /brand/returns Endpunkt.

const MOCK_RETURN_MONTHS = ["Dez", "Jan", "Feb", "Mär", "Apr", "Mai"]
const MOCK_RETURN_TREND  = [9.1, 8.6, 8.2, 7.7, 7.2, 6.8]
const MOCK_REASONS = [
  { label: 'Größe passt nicht',     count: 34, meta: 'Häufigster Grund' },
  { label: 'Nicht wie beschrieben', count: 18, meta: ''                 },
  { label: 'Qualitätsproblem',      count: 12, meta: ''                 },
  { label: 'Falsch bestellt',       count: 8,  meta: ''                 },
  { label: 'Artikel beschädigt',    count: 6,  meta: ''                 },
]

// Trend + Gründe (Grid2):
// import { VAreaChart, ReasonRow, Grid2 } from './vshared'
// <Grid2>
//   <VCard eyebrow="Quoten-Trend" title="Retourenquote — 6 Monate">
//     <VAreaChart data={MOCK_RETURN_TREND} labels={MOCK_RETURN_MONTHS} fmt={v => `${v}%`} height={200} />
//   </VCard>
//   <VCard eyebrow="Rückgabegründe" title="Analyse">
//     {MOCK_REASONS.map(r => {
//       const totalReasons = MOCK_REASONS.reduce((s, r) => s + r.count, 0)
//       return <ReasonRow key={r.label} label={r.label} count={r.count} total={totalReasons} meta={r.meta} />
//     })}
//   </VCard>
// </Grid2>
*/
