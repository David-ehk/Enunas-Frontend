'use client'

import { useEffect, useState } from 'react'
import { Plus, Pencil } from 'lucide-react'
import { businessApi, businessErrorMessage } from '@/lib/api/modules/businessApi'
import {
  COST_CATEGORIES, categoryLabel, needsChannel, VAT_TREATMENTS, VAT_LABELS, emptyRecurringForm, recurringToForm,
  validateRecurringForm, toRecurringRequest, toRecurringPatch, fmtMoney, berlinMonth,
} from '@/lib/business'
import type { FormErrors, RecurringCost, RecurringForm, VatTreatment } from '@/lib/business'
import { SectionCard, EmptyState, Loader, TH, TD, TableRow } from '../shared'
import { FONT, inputCls, Field, Notice, Badge, Button, Drawer } from './ui'

function RecurringFormPanel({
  editing, suppliers, onSaved, onCancel,
}: { editing: RecurringCost | null; suppliers: string[]; onSaved: () => void; onCancel: () => void }) {
  const [f, setF] = useState<RecurringForm>(editing ? recurringToForm(editing) : emptyRecurringForm(berlinMonth()))
  const [errors, setErrors] = useState<FormErrors>({})
  const [busy, setBusy] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const set = <K extends keyof RecurringForm>(k: K, v: RecurringForm[K]) => { setF(p => ({ ...p, [k]: v })); setErrors(p => ({ ...p, [k]: undefined })) }
  const lastMonthLocked = !!editing?.lastMonth

  async function submit() {
    const e = validateRecurringForm(f)
    setErrors(e)
    if (Object.keys(e).length) return
    setBusy(true); setServerError(null)
    try {
      if (editing) await businessApi.updateRecurring(editing.id, toRecurringPatch(f))
      else await businessApi.createRecurring(toRecurringRequest(f))
      onSaved()
    } catch (err) { setServerError(businessErrorMessage(err)) }
    finally { setBusy(false) }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Anbieter" error={errors.supplier}>
          <input className={inputCls} list="business-recurring-suppliers" value={f.supplier} onChange={e => set('supplier', e.target.value)} />
          <datalist id="business-recurring-suppliers">{suppliers.map(s => <option key={s} value={s} />)}</datalist>
        </Field>
        <Field label="Kategorie">
          <select className={inputCls} value={f.category} onChange={e => set('category', e.target.value)}>
            {COST_CATEGORIES.map(c => <option key={c} value={c}>{categoryLabel(c)}</option>)}
          </select>
        </Field>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Field label="Erwartet / Monat (EUR)" error={errors.expectedAmount}>
          <input inputMode="decimal" className={inputCls} value={f.expectedAmount} onChange={e => set('expectedAmount', e.target.value)} />
        </Field>
        <Field label="USt-Behandlung">
          <select className={inputCls} value={f.vatTreatment} onChange={e => set('vatTreatment', e.target.value as VatTreatment)}>
            {VAT_TREATMENTS.map(t => <option key={t} value={t}>{VAT_LABELS[t].label}</option>)}
          </select>
        </Field>
        <Field label="USt-Satz %" error={errors.vatRate}>
          <input inputMode="decimal" className={inputCls} disabled={f.vatTreatment === 'NO_VAT'}
            value={f.vatTreatment === 'NO_VAT' ? '0' : f.vatRate} onChange={e => set('vatRate', e.target.value)} />
        </Field>
      </div>
      {(needsChannel(f.category) || f.channel) && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Kanal" error={errors.channel} hint="Immer gleich schreiben, z. B. „meta“.">
            <input className={inputCls} value={f.channel} onChange={e => set('channel', e.target.value)} />
          </Field>
          <Field label="Kampagne (optional)">
            <input className={inputCls} value={f.campaign} onChange={e => set('campaign', e.target.value)} />
          </Field>
        </div>
      )}
      <Field label="Beschreibung (optional)">
        <input className={inputCls} value={f.description} onChange={e => set('description', e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Erster Monat" error={errors.firstMonth}>
          <input type="month" className={inputCls} value={f.firstMonth} onChange={e => set('firstMonth', e.target.value)} />
        </Field>
        <Field label="Letzter Monat (optional)" error={errors.lastMonth}
          hint={lastMonthLocked ? 'Einmal gesetzt, lässt er sich nicht mehr leeren.' : undefined}>
          <input type="month" className={inputCls} value={f.lastMonth}
            onChange={e => { if (!(lastMonthLocked && !e.target.value)) set('lastMonth', e.target.value) }} />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-[13px] text-[#2D2D2D] cursor-pointer" style={FONT}>
        <input type="checkbox" className="accent-[#370E4D]" checked={f.active} onChange={e => set('active', e.target.checked)} />
        Aktiv
      </label>
      {editing && (
        <Notice tone="info">Bei einer Preisänderung: hier einen letzten Monat setzen und neue wiederkehrende Kosten anlegen. Nicht bestätigte vergangene Monate nehmen sonst die aktuellen Werte.</Notice>
      )}
      {serverError && <Notice tone="error">{serverError}</Notice>}
      <div className="flex justify-end gap-2 pt-2 border-t border-[#F0F0EB]">
        <Button variant="ghost" onClick={onCancel} disabled={busy}>Abbrechen</Button>
        <Button variant="primary" onClick={submit} disabled={busy}>{busy ? 'Wird gespeichert…' : 'Speichern'}</Button>
      </div>
    </div>
  )
}

export default function BusinessRecurring() {
  const [list, setList] = useState<RecurringCost[] | null>(null)
  const [suppliers, setSuppliers] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [panel, setPanel] = useState<{ editing: RecurringCost | null } | null>(null)

  async function load() {
    setLoading(true); setError(null)
    try { setList(await businessApi.listRecurring()) }
    catch (err) { setError(businessErrorMessage(err)) }
    finally { setLoading(false) }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
    businessApi.suppliers().then(setSuppliers).catch(() => {})
  }, [])

  return (
    <div className="space-y-4">
      <Notice tone="info">
        Jeder aktive Posten erscheint in jedem laufenden und vergangenen Monat als <strong>erwartet</strong>, bis er in der Übersicht bestätigt wird.
        Erwartete Beträge sind in den Kosten schon enthalten. Wird der bestätigende Eintrag storniert, ist der Posten wieder erwartet.
      </Notice>
      <SectionCard title="Wiederkehrende Kosten" count={list?.length}
        action={<Button variant="primary" onClick={() => setPanel({ editing: null })}><Plus className="w-3.5 h-3.5" />Neu</Button>}>
        {error && <div className="p-4"><Notice tone="error">{error}</Notice></div>}
        {loading ? <Loader /> : !list ? null : list.length === 0 ? <EmptyState message="Noch keine wiederkehrenden Kosten." /> : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr><TH>Anbieter</TH><TH>Kategorie</TH><TH right>Erwartet</TH><TH>USt</TH><TH>Zeitraum</TH><TH>Status</TH><TH>Aktion</TH></tr></thead>
              <tbody>
                {list.map(r => (
                  <TableRow key={r.id} className={r.active ? undefined : 'opacity-50'}>
                    <TD className="font-medium text-[#0A0A0A]">{r.supplier}{r.description && <p className="text-[12px] font-normal text-[#6B6B6B]">{r.description}</p>}</TD>
                    <TD><Badge>{categoryLabel(r.category)}</Badge>{r.channel && <p className="text-[12px] text-[#6B6B6B] mt-1">{r.channel}{r.campaign ? ` · ${r.campaign}` : ''}</p>}</TD>
                    <TD className="text-right tabular-nums">{fmtMoney(r.expectedAmount)}</TD>
                    <TD className="text-[12px] text-[#6B6B6B]">{VAT_LABELS[r.vatTreatment]?.label ?? r.vatTreatment} · {r.vatRate} %</TD>
                    <TD className="tabular-nums text-[#6B6B6B]">{r.firstMonth} – {r.lastMonth ?? 'offen'}</TD>
                    <TD><Badge tone={r.active ? 'success' : 'info'}>{r.active ? 'Aktiv' : 'Inaktiv'}</Badge></TD>
                    <TD><Button variant="ghost" title="Bearbeiten" onClick={() => setPanel({ editing: r })}><Pencil className="w-3.5 h-3.5" /></Button></TD>
                  </TableRow>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
      {panel && (
        <Drawer title={panel.editing ? 'Wiederkehrende Kosten bearbeiten' : 'Neue wiederkehrende Kosten'} onClose={() => setPanel(null)}>
          <RecurringFormPanel editing={panel.editing} suppliers={suppliers}
            onSaved={() => { setPanel(null); load() }} onCancel={() => setPanel(null)} />
        </Drawer>
      )}
    </div>
  )
}
