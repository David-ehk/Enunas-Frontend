'use client'

import { useState } from 'react'
import { Download } from 'lucide-react'
import { businessApi, businessErrorMessage, saveFile } from '@/lib/api/modules/businessApi'
import { berlinMonth, lastMonths } from '@/lib/business'
import type { ApiOrder } from '@/types/api'
import { PageHeader } from '../shared'
import { FONT, inputCls, Notice, Button } from './ui'
import BusinessOverview from './BusinessOverview'
import type { NavTarget } from './BusinessOverview'
import BusinessEntries from './BusinessEntries'
import BusinessRecurring from './BusinessRecurring'
import BusinessExcluded from './BusinessExcluded'
import PstgReport from './PstgReport'
import { cn } from '@/lib/utils'

type View = 'overview' | 'entries' | 'recurring' | 'excluded' | 'pstg'

const VIEWS: { id: View; label: string }[] = [
  { id: 'overview',  label: 'Übersicht' },
  { id: 'entries',   label: 'Einträge' },
  { id: 'recurring', label: 'Wiederkehrende Kosten' },
  { id: 'excluded',  label: 'Ausgeschlossene Bestellungen' },
  { id: 'pstg',      label: 'PStTG-Bericht' },
]

function ExportControl() {
  // Default: the last finished month, the one worth backing up.
  const [month, setMonth] = useState(() => lastMonths(berlinMonth(), 2).from)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run() {
    setBusy(true); setError(null)
    try { saveFile(await businessApi.exportMonth(month)) }
    catch (err) { setError(businessErrorMessage(err)) }
    finally { setBusy(false) }
  }

  return (
    <div className="flex flex-col items-start sm:items-end gap-1 max-w-full">
      <div className="flex items-center gap-2">
        <input type="month" aria-label="Monat für die Sicherung" className={cn(inputCls, 'w-[150px]')} value={month}
          max={berlinMonth()} onChange={e => setMonth(e.target.value)} />
        <Button onClick={run} disabled={busy || !month}><Download className="w-3.5 h-3.5" />{busy ? 'Lädt…' : 'Monatssicherung herunterladen'}</Button>
      </div>
      {error && <span className="text-[12px] text-[#8B1E3F]" style={FONT}>{error}</span>}
    </div>
  )
}

export default function Business({ orders, onNavigate }: {
  /** null when they could not be loaded. */
  orders: ApiOrder[] | null
  onNavigate: (to: NavTarget) => void
}) {
  const [view, setView] = useState<View>('overview')

  return (
    <div className="space-y-5">
      <PageHeader joined title="Geschäfts" italicTitle="zahlen."
        sub="Geld raus neben Geld rein: Kosten, sonstige Einnahmen, Provision und was übrig bleibt."
        actions={<ExportControl />} />

      <Notice tone="info">
        <strong>Nur zur Orientierung.</strong> Nicht GoBD-konform; ersetzt weder Belege noch Buchhaltung. Steuerberatung fragen.
        Verlauf und „Stornieren statt Löschen“ sind nur Regeln der App — wer direkten Datenbankzugriff hat, kann Zeilen ändern.
        Deshalb einmal im Monat die Sicherung herunterladen und außerhalb des Datenbank-Anbieters aufbewahren.
        Gezählte Beträge setzen voraus, dass Enunas deutsche Vorsteuer erstatten kann — mit der Steuerberatung klären.
      </Notice>

      <div role="tablist" className="inline-flex flex-wrap gap-1 p-1 rounded-xl bg-white border border-[#E8E8E8]">
        {VIEWS.map(v => (
          <button key={v.id} role="tab" aria-selected={view === v.id} onClick={() => setView(v.id)}
            className={cn('h-8 px-3.5 rounded-lg text-[12px] font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#370E4D]/40',
              view === v.id ? 'bg-[#370E4D] text-white' : 'text-[#6B6B6B] hover:text-[#0A0A0A]')}
            style={FONT}>
            {v.label}
          </button>
        ))}
      </div>

      {view === 'overview'  && <BusinessOverview onNavigate={onNavigate} />}
      {view === 'entries'   && <BusinessEntries />}
      {view === 'recurring' && <BusinessRecurring />}
      {view === 'excluded'  && <BusinessExcluded orders={orders} />}
      {view === 'pstg'      && <PstgReport />}
    </div>
  )
}
