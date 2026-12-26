'use client'

import { useState } from 'react'
import { FetchError } from '@/lib/api'
import {
  paymentAlertsApi, paymentAlertCopy, alertBookingText, unclearRefundNote, resolveNoteError, resolveAlertErrorMessage, parseUtc,
  RESOLVE_NOTE_MAX,
} from '@/lib/api/modules/paymentAlertsApi'
import type { PaymentAlert } from '@/lib/api/modules/paymentAlertsApi'
import { PageHeader, SectionCard, EmptyState, fmtEur } from './shared'
import { AlertTriangle, CheckCircle } from 'lucide-react'

const FONT = { fontFamily: 'var(--font-league-spartan)' }

export const ALERTS_NOT_LOADED = 'Zahlungswarnungen konnten nicht geladen werden. Vor dem Genehmigen von Auszahlungen die Seite neu laden.'

export function fmtDetectedAt(detectedAt: string) {
  return parseUtc(detectedAt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })
}

export function AlertTypeBadge({ type, unclear = false }: { type: string; unclear?: boolean }) {
  const chargeback = type === 'CHARGEBACK'
  return (
    <span
      className="inline-flex items-center text-[12px] uppercase tracking-[0.1em] font-medium rounded-md px-2 py-0.5"
      style={{
        ...FONT,
        color: chargeback ? '#8B1E3F' : '#7A5C1E',
        background: chargeback ? 'rgba(139,30,63,0.08)' : 'rgba(122,92,30,0.08)',
      }}
    >
      {unclear ? 'Erstattung unklar' : paymentAlertCopy(type).label}
    </span>
  )
}

function AlertRow({ alert, onResolved }: { alert: PaymentAlert; onResolved: (id: number) => void }) {
  const [open, setOpen]       = useState(false)
  const [note, setNote]       = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError]     = useState<string | null>(null)

  async function submit() {
    const invalid = resolveNoteError(note)
    if (invalid) { setError(invalid); return }
    setSending(true); setError(null)
    try {
      await paymentAlertsApi.resolve(alert.id, note)
      onResolved(alert.id)
    } catch (err) {
      const status = err instanceof FetchError ? err.status : 0
      // Already resolved elsewhere: it is no longer open, so drop it from the list.
      if (status === 409) { onResolved(alert.id); return }
      setError(resolveAlertErrorMessage(status))
    } finally {
      setSending(false)
    }
  }

  const unclear = unclearRefundNote(alert) !== null
  const tooLong = note.trim().length > RESOLVE_NOTE_MAX

  return (
    <div className="px-6 py-5 border-b border-[#F5F5F0] last:border-b-0">
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <div className="flex items-center gap-3 flex-wrap">
            <AlertTypeBadge type={alert.type} unclear={unclear} />
            <span className="font-mono text-[13px] text-[#0A0A0A]">{alert.orderNumber}</span>
            <span className="text-[14px] font-semibold tabular-nums text-[#0A0A0A]" style={FONT}>{fmtEur(alert.amount)}</span>
          </div>
          <p className="text-[13px] text-[#2D2D2D] leading-relaxed max-w-[640px]" style={FONT}>
            {!unclear && `${paymentAlertCopy(alert.type).text} `}
            <strong className="font-semibold">{alertBookingText(alert)}</strong>
          </p>
          <p className="text-[12px] text-[#6B6B6B]" style={FONT}>
            Erkannt {fmtDetectedAt(alert.detectedAt)} · Mollie-Referenz{' '}
            <span className="font-mono">{alert.providerReference}</span>
          </p>
        </div>
        {!open && (
          <button
            onClick={() => setOpen(true)}
            className="shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-[12px] font-medium border border-[#370E4D]/30 text-[#370E4D] hover:bg-[#370E4D] hover:text-white transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#370E4D]/40"
            style={FONT}
          >
            <CheckCircle className="w-3.5 h-3.5" /> Als erledigt markieren
          </button>
        )}
      </div>

      {open && (
        <div className="mt-4 rounded-xl p-4 space-y-2" style={{ background: '#F8F8F5' }}>
          <label htmlFor={`alert-note-${alert.id}`} className="block text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B]" style={FONT}>
            Was wurde getan? (Pflicht)
          </label>
          <textarea
            id={`alert-note-${alert.id}`}
            autoFocus
            rows={3}
            value={note}
            onChange={e => { setNote(e.target.value); setError(null) }}
            placeholder="z. B. Marke informiert, Zahlung in Mollie geprüft"
            className="w-full text-[13px] border border-[#E8E8E8] bg-white rounded-lg px-3 py-2 focus:outline-none focus:border-[#370E4D]/40 transition-colors duration-200 resize-y"
            style={FONT}
          />
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <p className="text-[12px] text-[#6B6B6B]" style={FONT}>
              {alert.type === 'CHARGEBACK' || alert.type === 'EXTERNAL_REFUND'
                ? 'Danach kann für diese Bestellung wieder Geld gesendet werden. Nur schließen, wenn der Kunde nichts doppelt bekommt.'
                : 'Bucht kein Geld um — schließt nur die Warnung.'}
              <span className={`ml-2 tabular-nums ${tooLong ? 'text-[#8B1E3F]' : ''}`}>
                {note.trim().length}/{RESOLVE_NOTE_MAX}
              </span>
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => { setOpen(false); setNote(''); setError(null) }}
                disabled={sending}
                className="h-8 px-3 rounded-lg text-[12px] font-medium text-[#6B6B6B] hover:text-[#0A0A0A] transition-colors duration-200"
                style={FONT}
              >
                Abbrechen
              </button>
              <button
                onClick={submit}
                disabled={sending || !note.trim() || tooLong}
                className="h-8 px-3 rounded-lg text-[12px] font-medium text-white transition-colors duration-200 disabled:opacity-40 hover:bg-[#4A1566]"
                style={{ ...FONT, background: '#370E4D' }}
              >
                {sending ? 'Wird gespeichert…' : 'Als erledigt markieren'}
              </button>
            </div>
          </div>
          {error && <p className="text-[12px] text-[#8B1E3F]" style={FONT}>{error}</p>}
        </div>
      )}
    </div>
  )
}

export default function PaymentAlerts({
  alerts, onResolved,
}: {
  /** null when they could not be loaded. */
  alerts: PaymentAlert[] | null
  onResolved: (id: number) => void
}) {
  return (
    <div className="space-y-5">
      <PageHeader
       
        joined title="Zahlungs"
        italicTitle="warnungen."
        sub="Rückbuchungen, Erstattungen direkt in Mollie und fehlgeschlagene Erstattungen."
      />
      <div className="flex items-start gap-2 text-[12px] text-[#2D2D2D] bg-white border border-[#E8E8E8] rounded-xl px-4 py-3" style={FONT}>
        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#7A5C1E]" />
        Vor dem Genehmigen einer Auszahlung jede offene Warnung prüfen. Die Auszahlung wird nicht automatisch gesperrt.
      </div>
      <SectionCard title="Offene Warnungen" count={alerts?.length}>
        {!alerts ? <EmptyState message={ALERTS_NOT_LOADED} /> : alerts.length === 0
          ? <EmptyState message="Keine offenen Zahlungswarnungen." />
          : alerts.map(a => <AlertRow key={a.id} alert={a} onResolved={onResolved} />)}
      </SectionCard>
    </div>
  )
}
