'use client'

import { useEffect, useMemo, useState } from 'react'
import { Plus, Undo2 } from 'lucide-react'
import { businessApi, businessErrorMessage } from '@/lib/api/modules/businessApi'
import { parseUtc } from '@/lib/api/modules/paymentAlertsApi'
import { ADMIN_ORDERS_PAGE } from '@/lib/api/modules/adminApi'
import { ordersPageFull } from '@/lib/platformRevenue'
import { reasonError, fmtMoney } from '@/lib/business'
import type { ExcludedOrder } from '@/lib/business'
import type { ApiOrder } from '@/types/api'
import { SectionCard, EmptyState, Loader, TH, TD, TableRow } from '../shared'
import { FONT, inputCls, Field, Notice, Button, Drawer, ReasonForm } from './ui'
import { cn } from '@/lib/utils'

const fmtTs = (ts: string) => parseUtc(ts).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })

/** `orders` is null when they could not be loaded. */
export default function BusinessExcluded({ orders }: { orders: ApiOrder[] | null }) {
  const [list, setList] = useState<ExcludedOrder[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<ApiOrder | null>(null)
  const [reason, setReason] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [undoing, setUndoing] = useState<number | null>(null)

  async function load() {
    setLoading(true); setError(null)
    try { setList(await businessApi.listExcluded()) }
    catch (err) { setError(businessErrorMessage(err)) }
    finally { setLoading(false) }
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load() }, [])

  const excludedIds = useMemo(() => new Set(list?.map(x => String(x.orderId))), [list])
  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (orders ?? [])
      .filter(o => !excludedIds.has(String(o.id)))
      .filter(o => !q || [o.orderNumber, o.buyerEmail, String(o.id)].some(v => v?.toLowerCase().includes(q)))
      .slice(0, 30)
  }, [orders, query, excludedIds])

  function close() { setPicking(false); setPicked(null); setReason(''); setQuery(''); setFormError(null) }

  async function submit() {
    if (!picked) return
    const e = reasonError(reason)
    if (e) { setFormError(e); return }
    setBusy(true); setFormError(null)
    try {
      await businessApi.excludeOrder(Number(picked.id), reason)
      close(); load()
    } catch (err) { setFormError(businessErrorMessage(err, 'Diese Bestellung ist bereits ausgeschlossen.')) }
    finally { setBusy(false) }
  }

  async function unexclude(x: ExcludedOrder) {
    if (!window.confirm(`${x.orderNumber} wieder in alle Zahlen aufnehmen?`)) return
    setUndoing(x.orderId)
    try { await businessApi.unexcludeOrder(x.orderId); load() }
    catch (err) { setError(businessErrorMessage(err)) }
    finally { setUndoing(null) }
  }

  return (
    <div className="space-y-4">
      <Notice tone="warn">
        <strong>Nur für Test- und interne Bestellungen</strong> (eigene Bestellungen, Team-Bestellungen, Testkäufe).
        Sie fallen hier aus Umsatz, Provision und Kundenzahlen heraus — aber nicht aus Ledger, Auszahlungen oder Abrechnung.
        Eine echte Kundenbestellung auszuschließen lässt Dashboard und Brand-Auszahlung auseinanderlaufen.
        Echte Erstattungen laufen immer über Storno oder Rückgabe, nie über Ausschließen.
      </Notice>
      <SectionCard title="Ausgeschlossene Bestellungen" count={list?.length}
        action={<Button variant="primary" onClick={() => setPicking(true)}><Plus className="w-3.5 h-3.5" />Test- oder interne Bestellung ausschließen</Button>}>
        {error && <div className="p-4"><Notice tone="error">{error}</Notice></div>}
        {loading ? <Loader /> : !list ? null : list.length === 0 ? <EmptyState message="Keine Bestellung ausgeschlossen." /> : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr><TH>Bestellung</TH><TH>Grund</TH><TH>Ausgeschlossen</TH><TH>Aktion</TH></tr></thead>
              <tbody>
                {list.map(x => (
                  <TableRow key={x.orderId}>
                    <TD className="font-mono text-[13px] text-[#0A0A0A]">{x.orderNumber}</TD>
                    <TD className="text-[13px] text-[#2D2D2D]">{x.reason}</TD>
                    <TD className="text-[12px] text-[#6B6B6B]">{fmtTs(x.excludedAt)}<p>{x.excludedBy}</p></TD>
                    <TD>
                      <Button variant="ghost" onClick={() => unexclude(x)} disabled={undoing === x.orderId}>
                        <Undo2 className="w-3.5 h-3.5" />Wieder aufnehmen
                      </Button>
                    </TD>
                  </TableRow>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {picking && (
        <Drawer title="Test- oder interne Bestellung ausschließen" onClose={close}>
          <div className="space-y-4">
            <Notice tone="warn">Nur Test- oder interne Bestellungen. Die Abrechnung zählt sie weiter.</Notice>
            <Field label="Bestellung suchen" hint={orders && ordersPageFull(orders) ? `Durchsucht die letzten ${ADMIN_ORDERS_PAGE} Bestellungen.` : undefined}>
              <input className={inputCls} value={query} onChange={e => setQuery(e.target.value)} placeholder="Bestellnummer oder E-Mail" autoFocus />
            </Field>
            <ul className="max-h-[320px] overflow-y-auto rounded-xl border border-[#E8E8E8] divide-y divide-[#F5F5F0]">
              {candidates.length === 0 && <li className="px-4 py-3 text-[12px] text-[#6B6B6B]" style={FONT}>{orders ? 'Keine passende Bestellung.' : 'Bestellungen konnten nicht geladen werden.'}</li>}
              {candidates.map(o => (
                <li key={o.id}>
                  <button onClick={() => { setPicked(o); setFormError(null) }}
                    className={cn('w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 transition-colors duration-200 hover:bg-[#FAFAF8]',
                      picked?.id === o.id && 'bg-[rgba(55,14,77,0.06)]')} style={FONT}>
                    <span className="min-w-0">
                      <span className="font-mono text-[13px] text-[#0A0A0A]">{o.orderNumber ?? `#${o.id}`}</span>
                      <span className="block text-[12px] text-[#6B6B6B] truncate">{o.buyerEmail ?? '—'} · {new Date(o.createdAt).toLocaleDateString('de-DE')}</span>
                    </span>
                    <span className="text-[13px] tabular-nums text-[#2D2D2D] shrink-0">{fmtMoney(o.total ?? o.totalAmount ?? null)}</span>
                  </button>
                </li>
              ))}
            </ul>
            {picked && (
              <ReasonForm label={`Grund für ${picked.orderNumber ?? `#${picked.id}`} (Pflicht)`} placeholder="z. B. Eigener Testkauf"
                submitLabel="Ausschließen" busy={busy} error={formError} value={reason}
                onChange={v => { setReason(v); setFormError(null) }} onSubmit={submit} onCancel={() => setPicked(null)} />
            )}
          </div>
        </Drawer>
      )}
    </div>
  )
}
