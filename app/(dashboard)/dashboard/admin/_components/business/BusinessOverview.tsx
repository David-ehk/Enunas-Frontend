'use client'

import { useEffect, useState } from 'react'
import { ArrowRight, Check } from 'lucide-react'
import { businessApi, businessErrorMessage } from '@/lib/api/modules/businessApi'
import {
  fmtMoney, fmtRatio, fmtFraction, totalsRange, monthsBetween, lastMonths, berlinMonth, categoryLabel,
  confirmAmountError, parseAmount,
} from '@/lib/business'
import type { ExpectedItem, Overview, OverviewMonth, Totals } from '@/lib/business'
import { SectionCard, EmptyState, Loader, TH, TD, TableRow } from '../shared'
import { FONT, inputCls, Field, Notice, Badge, Button, Drawer, Figure } from './ui'
import { cn } from '@/lib/utils'

export type NavTarget = 'alerts' | 'settlements'

const LEFT_OVER_HINT = 'Provision + sonstige Einnahmen − Kosten. Kein Gewinn, nicht steuerpflichtig.'
const SALES_LABEL = 'Umsatz (inkl. USt, größtenteils Geld der Brands)'

function LinkButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className="group inline-flex items-center gap-1 underline underline-offset-2 hover:text-[#0A0A0A] transition-colors duration-200">
      {children}<ArrowRight className="w-3 h-3 transition-transform duration-200 ease-out-quart group-hover:translate-x-0.5 motion-reduce:transition-none" />
    </button>
  )
}

// ─── Totals ──────────────────────────────────────────────────────────────────

function TotalsBlock({ t, onNavigate }: { t: Totals; onNavigate: (to: NavTarget) => void }) {
  const futureStart = t.start !== null && t.start > t.through
  return (
    <SectionCard title={`Gesamt · ${totalsRange(t.start, t.through)}`}>
      <div className="p-6 space-y-5">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-5">
          <Figure label="Übrig" value={fmtMoney(t.leftOver)} hint={LEFT_OVER_HINT} strong negative={t.leftOver < 0} />
          <Figure label="Provision" value={fmtMoney(t.commission)} />
          <Figure label="Sonstige Einnahmen" value={fmtMoney(t.otherIncome)} />
          <Figure label="Alle Kosten" value={fmtMoney(t.allCosts)} />
          <Figure label={SALES_LABEL} value={fmtMoney(t.sales)} muted />
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-5 pt-4 border-t border-[#F0F0EB]">
          <Figure label="Marketing" value={fmtMoney(t.marketingSpend)} />
          <Figure label="ROAS auf Umsatz" value={fmtRatio(t.roasOnSales)} hint="Umsatz inkl. USt / Ausgaben, über alle Verkäufe" />
          <Figure label="ROAS auf Provision" value={fmtRatio(t.roasOnCommission)} />
          <Figure label="Neukunden" value={String(t.newCustomers)} hint={`Kosten je Neukunde: ${fmtMoney(t.costPerNewCustomer)}`} />
          <Figure label="Bestellende Kunden" value={String(t.orderingCustomers)} hint={`Kosten je Kunde: ${fmtMoney(t.allCostsPerOrderingCustomer)} — ein Durchschnitt, nicht was ein Kunde gekostet hat`} />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-xl border border-[#E8E8E8] px-4 py-3" style={FONT}>
            <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] mb-1">Offene Brand-Schulden · nicht abgezogen</p>
            <p className="text-[15px] tabular-nums text-[#0A0A0A]">{fmtMoney(t.unrecoveredBrandDebt)}</p>
            <p className="text-[12px] text-[#6B6B6B] mt-1">Geld, das Brands schulden — kommt vielleicht zurück, vielleicht nicht.</p>
          </div>
          {t.legacyCommissionGross > 0 && (
            <div className="rounded-xl border border-[#E8E8E8] px-4 py-3" style={FONT}>
              <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] mb-1">Alt-Provision brutto · nicht in „Übrig“</p>
              <p className="text-[15px] tabular-nums text-[#0A0A0A]">{fmtMoney(t.legacyCommissionGross)}</p>
              <p className="text-[12px] text-[#6B6B6B] mt-1">Provision aus der Zeit vor dem Netto-Modell, brutto inkl. USt.</p>
            </div>
          )}
        </div>
        {futureStart && <Notice tone="info">Beginnt {t.start}: bisher gibt es nur künftige wiederkehrende Kosten, die Zahlen reichen nur bis heute.</Notice>}
        {t.openPaymentAlerts > 0 && (
          <Notice tone="error">
            {t.openPaymentAlerts} Zahlungswarnung{t.openPaymentAlerts > 1 ? 'en sind' : ' ist'} offen (Rückbuchung oder Erstattung außerhalb der App). Umsatz und Provision sind evtl. zu hoch.{' '}
            <LinkButton onClick={() => onNavigate('alerts')}>Zu den Zahlungswarnungen</LinkButton>
          </Notice>
        )}
        {t.monthsWithoutCosts.length > 0 && (
          <Notice tone="warn">Keine Kosten erfasst für: {t.monthsWithoutCosts.join(', ')}. Die Summen sind zu hoch, bis sie nachgetragen sind. Ein Monat mit nur teilweise erfassten Kosten lässt sich nicht erkennen.</Notice>
        )}
        {t.monthsWithMollieFeesMissing.length > 0 && (
          <Notice tone="warn">
            Mollie-Gebühren fehlen für: {t.monthsWithMollieFeesMissing.join(', ')} — als 0 gezählt, die Kosten sind zu niedrig.{' '}
            <LinkButton onClick={() => onNavigate('settlements')}>Zur Abrechnung</LinkButton>
          </Notice>
        )}
      </div>
    </SectionCard>
  )
}

// ─── Month card ──────────────────────────────────────────────────────────────

function Breakdown({ title, rows }: { title: string; rows: { name: string; amount: number }[] }) {
  return (
    <div style={FONT}>
      <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] mb-2">{title}</p>
      {rows.length === 0 ? <p className="text-[12px] text-[#6B6B6B]">–</p> : (
        <ul className="space-y-1">
          {rows.map(r => (
            <li key={r.name} className="flex justify-between gap-3 text-[13px]">
              <span className="text-[#2D2D2D] truncate">{r.name}</span>
              <span className="tabular-nums text-[#0A0A0A]">{fmtMoney(r.amount)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function MonthCard({ m, onConfirm, onNavigate }: {
  m: OverviewMonth; onConfirm: (item: ExpectedItem) => void; onNavigate: (to: NavTarget) => void
}) {
  return (
    <SectionCard title={new Date(`${m.month}-01T12:00:00`).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })}
      action={
        <div className="flex gap-1.5">
          {m.inProgress && <Badge tone="warn">Monat läuft noch</Badge>}
          {m.canStillChange && <Badge>Kann sich noch ändern</Badge>}
        </div>
      }>
      <div className="p-6 space-y-5">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-5">
          <Figure label="Übrig" value={fmtMoney(m.leftOver)} hint={LEFT_OVER_HINT} strong negative={m.leftOver < 0} />
          <Figure label="Provision" value={fmtMoney(m.commission)} hint={m.commissionRate !== null ? `Quote ${fmtFraction(m.commissionRate)}` : undefined} />
          <Figure label="Sonstige Einnahmen" value={fmtMoney(m.otherIncome)} />
          <Figure label="Alle Kosten" value={fmtMoney(m.allCosts)} />
          <Figure label={SALES_LABEL} value={fmtMoney(m.sales)} muted />
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-5 pt-4 border-t border-[#F0F0EB]">
          <Figure label="Marketing" value={fmtMoney(m.marketingSpend)} />
          <Figure label="ROAS auf Umsatz" value={fmtRatio(m.roasOnSales)} hint="Umsatz inkl. USt / Ausgaben — alle Verkäufe, auch ohne Werbung" />
          <Figure label="ROAS auf Provision" value={fmtRatio(m.roasOnCommission)} />
          <Figure label="Bestellungen" value={String(m.orders)} />
          <Figure label="Neukunden" value={String(m.newCustomers)} hint={`Kosten je Neukunde: ${fmtMoney(m.costPerNewCustomer)}`} />
          <Figure label="Bestellende Kunden" value={String(m.orderingCustomers)} hint={`Alle Kosten je Kunde: ${fmtMoney(m.allCostsPerOrderingCustomer)} — ein Durchschnitt, nicht was ein Kunde gekostet hat`} />
          <Figure label="Geld je Bestellung" value={fmtMoney(m.moneyPerOrder)} hint="Provision je Bestellung minus Mollie-Gebühr je Bestellung" negative={(m.moneyPerOrder ?? 0) < 0} />
          <Figure label="Rückgabequote" value={fmtFraction(m.returnRate)} hint="Erstattungen / Brutto-Umsatz" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4 border-t border-[#F0F0EB]">
          <Breakdown title="Kosten nach Kategorie" rows={m.costsByCategory.map(c => ({ name: categoryLabel(c.category), amount: c.amount }))} />
          <Breakdown title="Kosten nach Anbieter" rows={m.costsBySupplier.map(c => ({ name: c.supplier, amount: c.amount }))} />
          <div className="space-y-3" style={FONT}>
            <div>
              <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] mb-1">Plattform-Rabatte</p>
              <p className="text-[13px] tabular-nums text-[#0A0A0A]">{fmtMoney(m.platformDiscounts)}</p>
              <p className="text-[12px] text-[#6B6B6B]">Nur Information — senkt die Provision bereits.</p>
            </div>
            <div>
              <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] mb-1">Angebot nach dem Kauf</p>
              <p className="text-[13px] tabular-nums text-[#0A0A0A]">
                {m.upsellOrders} {m.upsellOrders === 1 ? 'Bestellung' : 'Bestellungen'} · {fmtMoney(m.upsellCost)} Kosten
              </p>
              <p className="text-[12px] text-[#6B6B6B]">In den Plattform-Rabatten enthalten. Ohne stornierte und erstattete Bestellungen.</p>
            </div>
            <div>
              <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] mb-1">Mollie-Gebühren</p>
              <p className="text-[13px] tabular-nums text-[#0A0A0A]">{m.mollieFees === null ? 'nicht erfasst' : fmtMoney(m.mollieFees)}</p>
            </div>
          </div>
        </div>

        {(m.expectedItems.length > 0 || m.unconfirmed > 0) && (
          <div className="rounded-xl border px-4 py-3 space-y-2" style={{ ...FONT, borderColor: 'rgba(122,92,30,0.25)', background: 'rgba(122,92,30,0.04)' }}>
            <p className="text-[12px] text-[#7A5C1E]"><strong>{fmtMoney(m.unconfirmed)}</strong> der Kosten sind erwartet, nicht bestätigt.</p>
            <ul className="space-y-1.5">
              {m.expectedItems.map(item => (
                <li key={item.recurringCostId} className="flex items-center justify-between gap-3 flex-wrap">
                  <span className="text-[13px] text-[#2D2D2D]">
                    Erwartet: <strong className="font-medium">{item.supplier}</strong> {fmtMoney(item.expectedAmount)}, noch nicht bestätigt
                    <span className="text-[#6B6B6B]"> · {categoryLabel(item.category)}</span>
                  </span>
                  <Button onClick={() => onConfirm(item)}><Check className="w-3.5 h-3.5" />Bestätigen</Button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="space-y-2">
          {m.mollieFeesMissing && (
            <Notice tone="warn">Mollie-Gebühren für diesen Monat nicht erfasst; als 0 gezählt, die Kosten sind zu niedrig.{' '}
              <LinkButton onClick={() => onNavigate('settlements')}>Zur Abrechnung</LinkButton></Notice>
          )}
          {m.excludedSales > 0 && <Notice tone="info">Herausgenommen: {fmtMoney(m.excludedSales)} aus Test-/internen Bestellungen.</Notice>}
          {m.leftOver < 0 && <Notice tone="info">Ein negativer Monat kann von einer Erstattung kommen — sie zählt im Monat ihrer Buchung.</Notice>}
        </div>

        <div className="pt-2">
          <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] mb-2" style={FONT}>Je Brand</p>
          {m.brands.length === 0 ? <p className="text-[12px] text-[#6B6B6B]" style={FONT}>Keine Brand-Umsätze.</p> : (
            <div className="overflow-x-auto rounded-xl border border-[#F0F0EB]">
              <table className="w-full">
                <thead><tr><TH>Brand</TH><TH right>Umsatz</TH><TH right>Provision</TH><TH right>Erstattungen</TH><TH right>Rückgabequote</TH><TH right>Bestellungen</TH></tr></thead>
                <tbody>
                  {m.brands.map(b => (
                    <TableRow key={b.brandId}>
                      <TD className="font-medium text-[#0A0A0A]">{b.brandName}</TD>
                      <TD className="text-right tabular-nums">{fmtMoney(b.sales)}</TD>
                      <TD className={cn('text-right tabular-nums', b.commission < 0 && 'text-[#8B1E3F]')}>{fmtMoney(b.commission)}</TD>
                      <TD className={cn('text-right tabular-nums', b.refunds < 0 && 'text-[#8B1E3F]')}>{fmtMoney(b.refunds)}</TD>
                      <TD className="text-right tabular-nums">{fmtFraction(b.returnRate)}</TD>
                      <TD className="text-right tabular-nums">{b.orders}</TD>
                    </TableRow>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </SectionCard>
  )
}

// ─── Confirm expected item ───────────────────────────────────────────────────

function ConfirmPanel({ item, onDone, onCancel }: { item: ExpectedItem; onDone: () => void; onCancel: () => void }) {
  const [amount, setAmount] = useState(String(item.expectedAmount).replace('.', ','))
  const [entryDate, setEntryDate] = useState('')
  const [vatAmount, setVatAmount] = useState('')
  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit() {
    const e = confirmAmountError(amount)
    if (e) { setError(e); return }
    if (vatAmount.trim() && parseAmount(vatAmount) === null) { setError('USt-Betrag ist ungültig.'); return }
    setBusy(true); setError(null)
    try {
      await businessApi.confirmRecurring(item.recurringCostId, {
        month: item.month,
        amount: parseAmount(amount) ?? 0,
        entryDate: entryDate || null,
        vatAmount: vatAmount.trim() ? parseAmount(vatAmount) : null,
        invoiceNumber: invoiceNumber.trim() || null,
        note: note.trim() || null,
      })
      onDone()
    } catch (err) { setError(businessErrorMessage(err, 'Dieser Monat ist bereits bestätigt.')) }
    finally { setBusy(false) }
  }

  return (
    <div className="space-y-4">
      <p className="text-[13px] text-[#2D2D2D]" style={FONT}>
        <strong>{item.supplier}</strong> · {item.month} · erwartet {fmtMoney(item.expectedAmount)}
      </p>
      <Field label="Tatsächlicher Betrag in EUR" hint="0 ist erlaubt.">
        <input autoFocus inputMode="decimal" className={inputCls} value={amount} onChange={e => { setAmount(e.target.value); setError(null) }} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Datum (optional)" hint="Leer = Monatserster.">
          <input type="date" className={inputCls} value={entryDate} onChange={e => setEntryDate(e.target.value)} />
        </Field>
        <Field label="USt-Betrag (optional)">
          <input inputMode="decimal" className={inputCls} value={vatAmount} onChange={e => setVatAmount(e.target.value)} />
        </Field>
      </div>
      <Field label="Rechnungsnr. (optional)">
        <input className={inputCls} value={invoiceNumber} onChange={e => setInvoiceNumber(e.target.value)} />
      </Field>
      <Field label="Notiz (optional)">
        <input className={inputCls} value={note} onChange={e => setNote(e.target.value)} />
      </Field>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex justify-end gap-2 pt-2 border-t border-[#F0F0EB]">
        <Button variant="ghost" onClick={onCancel} disabled={busy}>Abbrechen</Button>
        <Button variant="primary" onClick={submit} disabled={busy}>{busy ? 'Wird gespeichert…' : 'Bestätigen'}</Button>
      </div>
    </div>
  )
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function BusinessOverview({ onNavigate }: { onNavigate: (to: NavTarget) => void }) {
  const [range, setRange] = useState(() => lastMonths(berlinMonth(), 6))
  const [overview, setOverview] = useState<Overview | null>(null)
  const [totals, setTotals] = useState<Totals | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<ExpectedItem | null>(null)

  const span = range.from && range.to ? monthsBetween(range.from, range.to) : 0
  const rangeError = !range.from || !range.to ? 'Zeitraum wählen.' : span < 1 ? '„Von“ liegt nach „Bis“.' : span > 24 ? 'Höchstens 24 Monate.' : null

  async function load() {
    if (rangeError) return
    setLoading(true); setError(null)
    try {
      const [o, t] = await Promise.all([businessApi.overview(range.from, range.to), businessApi.totals()])
      setOverview(o); setTotals(t)
    } catch (err) { setError(businessErrorMessage(err)) }
    finally { setLoading(false) }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range.from, range.to])

  const months = [...(overview?.months ?? [])].sort((a, b) => b.month.localeCompare(a.month))
  const be = overview?.breakEven

  return (
    <div className="space-y-5">
      {be && (
        <div className="rounded-xl px-6 py-5 text-white" style={{ ...FONT, background: '#370E4D' }}>
          <p className="text-[12px] uppercase tracking-[0.06em] text-white/50 mb-2">Break-even · {be.month}</p>
          <p className="text-[15px] leading-relaxed">
            Um die Fixkosten diesen Monat zu decken, braucht es etwa{' '}
            <strong className="text-[22px] font-semibold tabular-nums">{fmtMoney(be.salesNeeded)}</strong> Umsatz (inkl. USt).
          </p>
          <p className="text-[12px] text-white/60 mt-2 tabular-nums">
            Fixkosten {fmtMoney(be.fixedCosts)} − wiederkehrende Einnahmen {fmtMoney(be.recurringOtherIncome)} = benötigte Provision {fmtMoney(be.commissionNeeded)} · Provisionsquote {fmtFraction(be.effectiveCommissionRate)}
          </p>
        </div>
      )}

      {totals && <TotalsBlock t={totals} onNavigate={onNavigate} />}

      <div className="flex items-end gap-3 flex-wrap">
        <Field label="Von" error={undefined}>
          <input type="month" className={inputCls} value={range.from} onChange={e => setRange(r => ({ ...r, from: e.target.value }))} />
        </Field>
        <Field label="Bis">
          <input type="month" className={inputCls} value={range.to} onChange={e => setRange(r => ({ ...r, to: e.target.value }))} />
        </Field>
        <div className="flex gap-1.5 pb-0.5">
          {[3, 6, 12, 24].map(n => (
            <Button key={n} variant="ghost" onClick={() => setRange(lastMonths(berlinMonth(), n))}>{n} Mon.</Button>
          ))}
        </div>
        {rangeError && <span className="text-[12px] text-[#8B1E3F] pb-2" style={FONT}>{rangeError}</span>}
      </div>

      {error && <Notice tone="error">{error}</Notice>}
      {loading ? <Loader /> : months.length === 0 ? <EmptyState message="Keine Monate im Zeitraum." /> : (
        <div className="space-y-5">
          {months.map(m => <MonthCard key={m.month} m={m} onConfirm={setConfirming} onNavigate={onNavigate} />)}
        </div>
      )}

      {confirming && (
        <Drawer title="Erwartete Kosten bestätigen" onClose={() => setConfirming(null)} width={440}>
          <ConfirmPanel item={confirming} onCancel={() => setConfirming(null)} onDone={() => { setConfirming(null); load() }} />
        </Drawer>
      )}
    </div>
  )
}
