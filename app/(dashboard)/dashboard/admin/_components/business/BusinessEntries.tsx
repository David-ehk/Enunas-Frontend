'use client'

import { useEffect, useMemo, useState } from 'react'
import { Plus, Download, Pencil, Ban, History } from 'lucide-react'
import { businessApi, businessErrorMessage, saveFile } from '@/lib/api/modules/businessApi'
import type { EntryFilters } from '@/lib/api/modules/businessApi'
import { parseUtc } from '@/lib/api/modules/paymentAlertsApi'
import {
  categoriesFor, categoryLabel, needsChannel, allowsVatOverride, vatPreview, parseAmount,
  emptyEntryForm, validateEntryForm, toEntryRequest, entryToForm, historyDiffs, reasonError,
  duplicateWarningText, fmtMoney, berlinDate, VAT_TREATMENTS, VAT_LABELS, COST_CATEGORIES, INCOME_CATEGORIES,
} from '@/lib/business'
import type { BusinessEntry, EntryForm, EntryHistoryRow, FormErrors, VatTreatment } from '@/lib/business'
import { SectionCard, EmptyState, Loader, TH, TD, TableRow } from '../shared'
import { FONT, inputCls, Field, Notice, Badge, Button, Drawer, ReasonForm } from './ui'
import { cn } from '@/lib/utils'

const fmtTs = (ts: string | null) => (ts ? parseUtc(ts).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }) : '–')

const FIELD_LABELS: Record<string, string> = {
  type: 'Art', category: 'Kategorie', supplier: 'Anbieter', description: 'Beschreibung', note: 'Notiz',
  entryDate: 'Datum', countingMonth: 'Zählmonat', amount: 'Betrag', originalAmount: 'Originalbetrag',
  originalCurrency: 'Währung', vatTreatment: 'USt-Behandlung', vatRate: 'USt-Satz', vatAmount: 'USt',
  countedAmount: 'Gezählt', channel: 'Kanal', campaign: 'Kampagne', invoiceNumber: 'Rechnungsnr.',
  receiptLocation: 'Beleg-Ablage', paidPrivately: 'Privat bezahlt', voidedAt: 'Storniert am',
  voidedBy: 'Storniert von', voidReason: 'Stornogrund', recurringCostId: 'Wiederkehrende Kosten',
}

const ACTION_LABELS: Record<string, string> = { CREATE: 'Angelegt', EDIT: 'Bearbeitet', VOID: 'Storniert' }

const showValue = (v: unknown) => (v === null || v === undefined || v === '' ? '–' : typeof v === 'boolean' ? (v ? 'Ja' : 'Nein') : String(v))

// ─── Form ────────────────────────────────────────────────────────────────────

export function EntryFormPanel({
  initial, editingId, suppliers, channels, onSaved, onCancel,
}: {
  initial: EntryForm; editingId: number | null; suppliers: string[]; channels: string[]
  onSaved: (entry: BusinessEntry) => void; onCancel: () => void
}) {
  const [f, setF] = useState<EntryForm>(initial)
  const [errors, setErrors] = useState<FormErrors>({})
  const [busy, setBusy] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)

  const set = <K extends keyof EntryForm>(k: K, v: EntryForm[K]) => { setF(p => ({ ...p, [k]: v })); setErrors(p => ({ ...p, [k]: undefined })) }

  const amount = parseAmount(f.amount)
  const rate = f.vatTreatment === 'NO_VAT' ? 0 : parseAmount(f.vatRate)
  const override = allowsVatOverride(f.vatTreatment) && f.vatAmount.trim() ? parseAmount(f.vatAmount) : null
  const preview = amount !== null && rate !== null ? vatPreview(amount, f.vatTreatment, rate, override) : null

  async function submit() {
    const e = validateEntryForm(f)
    setErrors(e)
    if (Object.keys(e).length) return
    setBusy(true); setServerError(null)
    try {
      const body = toEntryRequest(f)
      const saved = editingId === null ? await businessApi.createEntry(body) : await businessApi.updateEntry(editingId, body)
      onSaved(saved)
    } catch (err) {
      setServerError(businessErrorMessage(err, 'Eintrag ist storniert und kann nicht mehr bearbeitet werden.'))
    } finally { setBusy(false) }
  }

  const setType = (type: EntryForm['type']) => setF(p => ({
    ...p, type, category: categoriesFor(type).includes(p.category) ? p.category : categoriesFor(type)[0],
  }))

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Art">
          <select className={inputCls} value={f.type} onChange={e => setType(e.target.value as EntryForm['type'])}>
            <option value="COST">Kosten</option>
            <option value="INCOME">Einnahme</option>
          </select>
        </Field>
        <Field label="Kategorie">
          <select className={inputCls} value={f.category} onChange={e => set('category', e.target.value)}>
            {categoriesFor(f.type).map(c => <option key={c} value={c}>{categoryLabel(c)}</option>)}
          </select>
        </Field>
      </div>

      <Field label={f.type === 'INCOME' ? 'Gegenpartei' : 'Anbieter'} error={errors.supplier}>
        <input className={inputCls} list="business-suppliers" value={f.supplier} onChange={e => set('supplier', e.target.value)} />
        <datalist id="business-suppliers">{suppliers.map(s => <option key={s} value={s} />)}</datalist>
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Datum" error={errors.entryDate}>
          <input type="date" className={inputCls} value={f.entryDate} onChange={e => set('entryDate', e.target.value)} />
        </Field>
        <Field label="Zählmonat (optional)" hint={f.category === 'ADS' ? 'Monat, in dem die Werbung lief.' : 'Leer = Monat des Datums.'}>
          <input type="month" className={inputCls} value={f.countingMonth} onChange={e => set('countingMonth', e.target.value)} />
        </Field>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Betrag in EUR" error={errors.amount}
          hint={f.type === 'COST' ? 'Negativ für eine Gutschrift des Anbieters.' : undefined}>
          <input inputMode="decimal" className={inputCls} value={f.amount} onChange={e => set('amount', e.target.value)} placeholder="119,00" />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Originalbetrag" error={errors.originalAmount}>
            <input inputMode="decimal" className={inputCls} value={f.originalAmount} onChange={e => set('originalAmount', e.target.value)} />
          </Field>
          <Field label="Währung" error={errors.originalCurrency}>
            <input className={inputCls} maxLength={3} value={f.originalCurrency} onChange={e => set('originalCurrency', e.target.value)} placeholder="USD" />
          </Field>
        </div>
      </div>
      <p className="text-[12px] text-[#6B6B6B] -mt-2" style={FONT}>
        Kein Wechselkurs-Abruf: den EUR-Betrag eintragen, den die Bank abgebucht hat.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Field label="USt-Behandlung" className="col-span-3 sm:col-span-1">
          <select className={inputCls} value={f.vatTreatment} onChange={e => set('vatTreatment', e.target.value as VatTreatment)}>
            {VAT_TREATMENTS.map(t => <option key={t} value={t}>{VAT_LABELS[t].label}</option>)}
          </select>
        </Field>
        <Field label="USt-Satz %" error={errors.vatRate}>
          <input inputMode="decimal" className={inputCls} disabled={f.vatTreatment === 'NO_VAT'}
            value={f.vatTreatment === 'NO_VAT' ? '0' : f.vatRate} onChange={e => set('vatRate', e.target.value)} />
        </Field>
        <Field label="USt-Betrag (optional)" error={errors.vatAmount}>
          <input inputMode="decimal" className={inputCls} disabled={!allowsVatOverride(f.vatTreatment)}
            value={f.vatAmount} onChange={e => set('vatAmount', e.target.value)} placeholder="nur bei Mischsätzen" />
        </Field>
      </div>
      <p className="text-[12px] text-[#6B6B6B] -mt-2" style={FONT}>{VAT_LABELS[f.vatTreatment].hint}</p>
      {preview && amount !== null && (
        <p className="text-[13px] text-[#0A0A0A] tabular-nums rounded-lg px-3 py-2" style={{ ...FONT, background: '#F5F5F0' }}>
          Gezählt: <strong className="font-semibold">{fmtMoney(preview.counted)}</strong>
          <span className="text-[#6B6B6B]"> (USt {fmtMoney(preview.vat)} {f.vatTreatment === 'REVERSE_CHARGE' ? 'zur Information, auf' : 'von'} {fmtMoney(amount)})</span>
        </p>
      )}

      {needsChannel(f.category) || f.channel ? (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Kanal" error={errors.channel} hint="Immer gleich schreiben, z. B. „meta“.">
            <input className={inputCls} list="business-channels" value={f.channel} onChange={e => set('channel', e.target.value)} />
            <datalist id="business-channels">{channels.map(c => <option key={c} value={c} />)}</datalist>
          </Field>
          <Field label="Kampagne (optional)">
            <input className={inputCls} value={f.campaign} onChange={e => set('campaign', e.target.value)} />
          </Field>
        </div>
      ) : null}
      {f.category === 'ADS' && (
        <Notice tone="warn">Entweder die monatlichen Werbeausgaben oder die einzelnen Kartenabbuchungen eintragen, nie beides. Die Duplikatwarnung erkennt das nicht, wenn die Beträge abweichen.</Notice>
      )}
      {f.category === 'CREATORS' && (
        <Notice tone="info">Jede Creator-Zahlung (Pauschale, ausgezahlter Anteil, für sie gekaufte Produkte) ist eigene Kosten auf dem Kanal dieses Creators.</Notice>
      )}
      {f.category === 'WRITE_OFF' && (
        <Notice tone="info">Eine aufgegebene Brand-Schuld. Das Guthaben der Brand wird dadurch nicht ausgeglichen.</Notice>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field label="Rechnungsnr. (optional)" hint="Mehrere Einträge dürfen eine Rechnung über Monate aufteilen.">
          <input className={inputCls} value={f.invoiceNumber} onChange={e => set('invoiceNumber', e.target.value)} />
        </Field>
        <Field label="Beleg-Ablage (optional)">
          <input className={inputCls} value={f.receiptLocation} onChange={e => set('receiptLocation', e.target.value)} placeholder="Drive/Belege/2026-12" />
        </Field>
      </div>
      <Field label="Beschreibung (optional)">
        <input className={inputCls} value={f.description} onChange={e => set('description', e.target.value)} />
      </Field>
      <Field label="Notiz (optional)">
        <textarea rows={2} className={cn(inputCls, 'h-auto py-2 resize-y')} value={f.note} onChange={e => set('note', e.target.value)} />
      </Field>
      <label className="flex items-start gap-2 text-[13px] text-[#2D2D2D] cursor-pointer" style={FONT}>
        <input type="checkbox" className="mt-0.5 accent-[#370E4D]" checked={f.paidPrivately} onChange={e => set('paidPrivately', e.target.checked)} />
        <span>Privat bezahlt <span className="text-[#6B6B6B]">— zählt trotzdem voll; die steuerliche Behandlung klärt die Steuerberatung.</span></span>
      </label>

      {serverError && <Notice tone="error">{serverError}</Notice>}
      <div className="flex justify-end gap-2 pt-2 border-t border-[#F0F0EB]">
        <Button variant="ghost" onClick={onCancel} disabled={busy}>Abbrechen</Button>
        <Button variant="primary" onClick={submit} disabled={busy}>{busy ? 'Wird gespeichert…' : editingId === null ? 'Eintrag speichern' : 'Änderungen speichern'}</Button>
      </div>
    </div>
  )
}

// ─── History ─────────────────────────────────────────────────────────────────

function HistoryPanel({ entry }: { entry: BusinessEntry }) {
  const [rows, setRows] = useState<EntryHistoryRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    businessApi.entryHistory(entry.id).then(setRows).catch(err => setError(businessErrorMessage(err)))
  }, [entry.id])

  if (error) return <Notice tone="error">{error}</Notice>
  if (!rows) return <Loader />
  const diffs = historyDiffs(rows, entry)
  return (
    <ol className="space-y-4">
      {rows.map((r, i) => (
        <li key={i} className="rounded-xl border border-[#E8E8E8] p-4" style={FONT}>
          <div className="flex items-center gap-2 flex-wrap mb-2">
            <Badge tone={r.action === 'VOID' ? 'error' : r.action === 'EDIT' ? 'warn' : 'success'}>{ACTION_LABELS[r.action] ?? r.action}</Badge>
            <span className="text-[12px] text-[#6B6B6B]">{fmtTs(r.changedAt)} · {r.adminEmail}</span>
          </div>
          {r.action === 'CREATE' ? <p className="text-[12px] text-[#6B6B6B]">Eintrag angelegt.</p>
            : diffs[i].length === 0 ? <p className="text-[12px] text-[#6B6B6B]">Keine Feldänderung erkannt.</p> : (
              <table className="w-full text-[12px]">
                <thead><tr className="text-[#6B6B6B] text-left"><th className="font-normal py-1 pr-2">Feld</th><th className="font-normal py-1 pr-2">Vorher</th><th className="font-normal py-1">Nachher</th></tr></thead>
                <tbody>
                  {diffs[i].map(d => (
                    <tr key={d.field} className="border-t border-[#F5F5F0] align-top">
                      <td className="py-1 pr-2 text-[#6B6B6B]">{FIELD_LABELS[d.field] ?? d.field}</td>
                      <td className="py-1 pr-2 text-[#8B1E3F] line-through decoration-[#8B1E3F]/40 break-all">{showValue(d.before)}</td>
                      <td className="py-1 text-[#1A5A3C] break-all">{showValue(d.after)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
        </li>
      ))}
    </ol>
  )
}

// ─── List ────────────────────────────────────────────────────────────────────

type Panel =
  | { kind: 'form'; editing: BusinessEntry | null }
  | { kind: 'void'; entry: BusinessEntry }
  | { kind: 'history'; entry: BusinessEntry }

export default function BusinessEntries() {
  const [filters, setFilters] = useState<EntryFilters>({ includeVoided: false })
  const [entries, setEntries] = useState<BusinessEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [suppliers, setSuppliers] = useState<string[]>([])
  const [allChannels, setAllChannels] = useState<string[]>([])
  const [panel, setPanel] = useState<Panel | null>(null)
  const [savedWarnings, setSavedWarnings] = useState<{ entry: BusinessEntry; warnings: string[] } | null>(null)
  const [voidReason, setVoidReason] = useState('')
  const [voidError, setVoidError] = useState<string | null>(null)
  const [voidBusy, setVoidBusy] = useState(false)
  const [downloading, setDownloading] = useState(false)

  async function load(f: EntryFilters) {
    setLoading(true); setError(null)
    try { setEntries(await businessApi.listEntries(f)) }
    catch (err) { setError(businessErrorMessage(err)) }
    finally { setLoading(false) }
  }

  function loadSuggestions() {
    businessApi.suppliers().then(setSuppliers).catch(() => {})
    businessApi.listEntries({ includeVoided: true })
      .then(list => setAllChannels([...new Set(list.map(e => e.channel?.trim()).filter((c): c is string => !!c))].sort()))
      .catch(() => {})
  }

  useEffect(() => {
    // Filters re-fetch the list; load sets its own loading flag.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load(filters)
  }, [filters])

  useEffect(() => { loadSuggestions() }, [])

  const setFilter = <K extends keyof EntryFilters>(k: K, v: EntryFilters[K]) => setFilters(p => ({ ...p, [k]: v }))

  const categoryOptions = useMemo(() => filters.type === 'INCOME' ? [...INCOME_CATEGORIES]
    : filters.type === 'COST' ? [...COST_CATEGORIES] : [...new Set([...COST_CATEGORIES, ...INCOME_CATEGORIES])], [filters.type])

  function onSaved(saved: BusinessEntry) {
    setPanel(null)
    setSavedWarnings(saved.duplicateWarnings?.length ? { entry: saved, warnings: saved.duplicateWarnings } : null)
    load(filters); loadSuggestions()
  }

  async function submitVoid(entry: BusinessEntry) {
    const e = reasonError(voidReason)
    if (e) { setVoidError(e); return }
    setVoidBusy(true); setVoidError(null)
    try {
      await businessApi.voidEntry(entry.id, voidReason)
      setPanel(null); setVoidReason('')
      if (savedWarnings?.entry.id === entry.id) setSavedWarnings(null)
      load(filters); loadSuggestions()
    } catch (err) {
      setVoidError(businessErrorMessage(err, 'Eintrag ist bereits storniert.'))
    } finally { setVoidBusy(false) }
  }

  async function downloadCsv() {
    setDownloading(true)
    try { saveFile(await businessApi.entriesCsv(filters)) }
    catch (err) { setError(businessErrorMessage(err)) }
    finally { setDownloading(false) }
  }

  return (
    <div className="space-y-4">
      {savedWarnings && (
        <Notice tone="warn">
          <p className="font-semibold mb-0.5">Gespeichert — möglicherweise doppelt:</p>
          <ul className="list-disc pl-4">{savedWarnings.warnings.map(w => <li key={w}>{duplicateWarningText(w)}</li>)}</ul>
          <p className="mt-1">
            Falls das ein Versehen war, den Eintrag stornieren.{' '}
            <button className="underline underline-offset-2 hover:text-[#0A0A0A] transition-colors duration-200"
              onClick={() => { setVoidReason('Doppelt erfasst'); setVoidError(null); setPanel({ kind: 'void', entry: savedWarnings.entry }) }}>
              Jetzt stornieren
            </button>
            {' · '}
            <button className="underline underline-offset-2 hover:text-[#0A0A0A] transition-colors duration-200" onClick={() => setSavedWarnings(null)}>Ausblenden</button>
          </p>
        </Notice>
      )}

      {/* Filters */}
      <div className="bg-white border border-[#E8E8E8] rounded-xl p-4 grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3 items-end">
        <Field label="Art">
          <select className={inputCls} value={filters.type ?? ''} onChange={e => setFilters(p => ({ ...p, type: e.target.value as EntryFilters['type'], category: '' }))}>
            <option value="">Alle</option><option value="COST">Kosten</option><option value="INCOME">Einnahmen</option>
          </select>
        </Field>
        <Field label="Von">
          <input type="month" className={inputCls} value={filters.from ?? ''} onChange={e => setFilter('from', e.target.value)} />
        </Field>
        <Field label="Bis">
          <input type="month" className={inputCls} value={filters.to ?? ''} onChange={e => setFilter('to', e.target.value)} />
        </Field>
        <Field label="Kategorie">
          <select className={inputCls} value={filters.category ?? ''} onChange={e => setFilter('category', e.target.value)}>
            <option value="">Alle</option>
            {categoryOptions.map(c => <option key={c} value={c}>{categoryLabel(c)}</option>)}
          </select>
        </Field>
        <Field label="Anbieter">
          <input className={inputCls} list="business-suppliers-filter" value={filters.supplier ?? ''} onChange={e => setFilter('supplier', e.target.value)} />
          <datalist id="business-suppliers-filter">{suppliers.map(s => <option key={s} value={s} />)}</datalist>
        </Field>
        <Field label="Kanal">
          <input className={inputCls} list="business-channels-filter" value={filters.channel ?? ''} onChange={e => setFilter('channel', e.target.value)} />
          <datalist id="business-channels-filter">{allChannels.map(c => <option key={c} value={c} />)}</datalist>
        </Field>
        <Field label="Privat bezahlt">
          <select className={inputCls} value={filters.paidPrivately === true ? 'yes' : filters.paidPrivately === false ? 'no' : ''}
            onChange={e => setFilter('paidPrivately', e.target.value === 'yes' ? true : e.target.value === 'no' ? false : null)}>
            <option value="">Alle</option><option value="yes">Ja</option><option value="no">Nein</option>
          </select>
        </Field>
        <label className="flex items-center gap-2 h-9 text-[13px] text-[#2D2D2D] cursor-pointer" style={FONT}>
          <input type="checkbox" className="accent-[#370E4D]" checked={!!filters.includeVoided} onChange={e => setFilter('includeVoided', e.target.checked)} />
          Stornierte zeigen
        </label>
      </div>

      <SectionCard title="Einträge" count={entries.length} action={
        <div className="flex gap-2">
          <Button onClick={downloadCsv} disabled={downloading}><Download className="w-3.5 h-3.5" />{downloading ? 'Lädt…' : 'CSV herunterladen'}</Button>
          <Button variant="primary" onClick={() => setPanel({ kind: 'form', editing: null })}><Plus className="w-3.5 h-3.5" />Neuer Eintrag</Button>
        </div>
      }>
        {error && <div className="p-4"><Notice tone="error">{error}</Notice></div>}
        {loading ? <Loader /> : entries.length === 0 ? <EmptyState message="Keine Einträge für diese Filter." /> : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr>
                <TH>Monat</TH><TH>Anbieter</TH><TH>Kategorie</TH><TH right>Betrag</TH><TH right>Gezählt</TH><TH>USt</TH><TH>Details</TH><TH>Aktion</TH>
              </tr></thead>
              <tbody>
                {entries.map(e => {
                  const voided = !!e.voidedAt
                  return (
                    <TableRow key={e.id} className={voided ? 'opacity-50' : undefined}>
                      <TD className="tabular-nums text-[#6B6B6B]">
                        {e.countingMonth}
                        <p className="text-[12px] text-[#6B6B6B]">{e.entryDate}</p>
                      </TD>
                      <TD>
                        <span className={cn('font-medium text-[#0A0A0A]', voided && 'line-through')}>{e.supplier}</span>
                        {e.description && <p className="text-[12px] text-[#6B6B6B]">{e.description}</p>}
                        {voided && <p className="text-[12px] text-[#8B1E3F]">Storniert: {e.voidReason}</p>}
                      </TD>
                      <TD>
                        <div className="flex flex-wrap gap-1">
                          <Badge tone={e.type === 'INCOME' ? 'success' : 'info'}>{e.type === 'INCOME' ? 'Einnahme' : 'Kosten'}</Badge>
                          <Badge>{categoryLabel(e.category)}</Badge>
                        </div>
                        {e.channel && <p className="text-[12px] text-[#6B6B6B] mt-1">{e.channel}{e.campaign ? ` · ${e.campaign}` : ''}</p>}
                      </TD>
                      <TD className="text-right tabular-nums">
                        {fmtMoney(e.amount)}
                        {e.originalAmount !== null && e.originalCurrency && <p className="text-[12px] text-[#6B6B6B]">{e.originalAmount} {e.originalCurrency}</p>}
                      </TD>
                      <TD className="text-right tabular-nums font-semibold">{fmtMoney(e.countedAmount)}</TD>
                      <TD className="text-[12px] text-[#6B6B6B]">{VAT_LABELS[e.vatTreatment]?.label ?? e.vatTreatment}<p>{e.vatRate} % · {fmtMoney(e.vatAmount)}</p></TD>
                      <TD className="text-[12px] text-[#6B6B6B]">
                        {e.invoiceNumber && <p>Rg. {e.invoiceNumber}</p>}
                        {e.paidPrivately && <p>Privat bezahlt</p>}
                        {e.recurringCostId !== null && <p>Wiederkehrend bestätigt</p>}
                      </TD>
                      <TD>
                        <div className="flex gap-1">
                          {!voided && <Button variant="ghost" title="Bearbeiten" onClick={() => setPanel({ kind: 'form', editing: e })}><Pencil className="w-3.5 h-3.5" /></Button>}
                          {!voided && <Button variant="ghost" title="Stornieren" onClick={() => { setVoidReason(''); setVoidError(null); setPanel({ kind: 'void', entry: e }) }}><Ban className="w-3.5 h-3.5" /></Button>}
                          <Button variant="ghost" title="Verlauf" onClick={() => setPanel({ kind: 'history', entry: e })}><History className="w-3.5 h-3.5" /></Button>
                        </div>
                      </TD>
                    </TableRow>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {panel?.kind === 'form' && (
        <Drawer title={panel.editing ? 'Eintrag bearbeiten' : 'Neuer Eintrag'} onClose={() => setPanel(null)}>
          <EntryFormPanel
            initial={panel.editing ? entryToForm(panel.editing) : emptyEntryForm(berlinDate())}
            editingId={panel.editing?.id ?? null}
            suppliers={suppliers} channels={allChannels}
            onSaved={onSaved} onCancel={() => setPanel(null)} />
        </Drawer>
      )}
      {panel?.kind === 'void' && (
        <Drawer title="Eintrag stornieren" onClose={() => setPanel(null)} width={440}>
          <div className="space-y-4">
            <p className="text-[13px] text-[#2D2D2D]" style={FONT}>
              <strong>{panel.entry.supplier}</strong> · {fmtMoney(panel.entry.amount)} · {panel.entry.countingMonth}
            </p>
            <Notice tone="info">Es gibt kein Löschen. Ein stornierter Eintrag lässt sich weder bearbeiten noch wiederherstellen — dafür einen neuen anlegen.</Notice>
            <ReasonForm label="Grund (Pflicht)" placeholder="z. B. Doppelt erfasst" submitLabel="Stornieren"
              busy={voidBusy} error={voidError} value={voidReason} onChange={v => { setVoidReason(v); setVoidError(null) }}
              onSubmit={() => submitVoid(panel.entry)} onCancel={() => setPanel(null)} />
          </div>
        </Drawer>
      )}
      {panel?.kind === 'history' && (
        <Drawer title={`Verlauf · ${panel.entry.supplier}`} onClose={() => setPanel(null)}>
          <HistoryPanel entry={panel.entry} />
        </Drawer>
      )}
    </div>
  )
}
