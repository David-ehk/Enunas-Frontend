'use client'

import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { taxReportApi, type PstgRow } from '@/lib/api/modules/taxReportApi'
import { saveFile } from '@/lib/api/modules/businessApi'
import { defaultReportYear, reportYears } from '@/lib/taxReport'
import { TH, TD, TableRow, Loader, EmptyState } from '../shared'
import { FONT, inputCls, Notice, Badge, Button } from './ui'
import { cn } from '@/lib/utils'

const eur = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })

export default function PstgReport() {
  const [year, setYear] = useState(() => defaultReportYear())
  const [rows, setRows] = useState<PstgRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    taxReportApi.get(year)
      .then(r => { if (!cancelled) setRows(r) })
      .catch(err => { if (!cancelled) setError(err instanceof Error ? err.message : 'Bericht konnte nicht geladen werden.') })
    return () => { cancelled = true }
  }, [year])

  function changeYear(y: number) { setRows(null); setError(null); setYear(y) }

  async function download() {
    setBusy(true); setError(null)
    try { saveFile({ blob: await taxReportApi.downloadCsv(year), filename: `pstg-report-${year}.csv` }) }
    catch (err) { setError(err instanceof Error ? err.message : 'Download fehlgeschlagen.') }
    finally { setBusy(false) }
  }

  return (
    <div className="space-y-4">
      <Notice tone="info">Entwurf für den Steuerberater, kein amtliches Meldeformat</Notice>

      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Berichtsjahr" className={cn(inputCls, 'w-[110px]')} value={year}
          onChange={e => changeYear(Number(e.target.value))} style={FONT}>
          {reportYears().map(y => <option key={y} value={y}>{y}</option>)}
        </select>
        <Button onClick={download} disabled={busy}>
          <Download className="w-3.5 h-3.5" />{busy ? 'Lädt…' : 'CSV herunterladen'}
        </Button>
      </div>

      {error && <p className="text-[11px] text-[#8B1E3F]" style={FONT}>{error}</p>}

      {rows === null && !error && <Loader />}
      {rows !== null && rows.length === 0 && <EmptyState message={`Keine bezahlten Bestellungen in ${year}.`} />}
      {rows !== null && rows.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-[#E8E8E8] bg-white">
          <table className="w-full" style={FONT}>
            <thead>
              <tr>
                <TH>Marke</TH>
                <TH right>Gesamtbetrag</TH>
                <TH right>Verkäufe</TH>
                <TH right>Gebühren</TH>
                <TH>Hinweise</TH>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <TableRow key={r.brandId}>
                  <TD>{r.legalName ?? `Marke ${r.brandId}`}</TD>
                  <TD className="text-right tabular-nums">{eur.format(r.totalConsideration)}</TD>
                  <TD className="text-right tabular-nums">{r.totalSales}</TD>
                  <TD className="text-right tabular-nums">{eur.format(r.totalFees)}</TD>
                  <TD>
                    <div className="flex flex-wrap gap-1.5">
                      {r.exempt && <Badge tone="success">befreit</Badge>}
                      {r.missingFields.length > 0 && (
                        <span title={r.missingFields.join(', ')}>
                          <Badge tone="warn">{r.missingFields.length} Angaben fehlen</Badge>
                        </span>
                      )}
                    </div>
                  </TD>
                </TableRow>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
