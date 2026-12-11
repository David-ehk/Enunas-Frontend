'use client'

import { useState } from 'react'
import { Pencil, Plus, Sparkles, Trash2 } from 'lucide-react'
import { sizeChartApi, sizeChartErrorMessage } from '@/lib/api/modules/sizeChartApi'
import {
  draftToChart, GENDER_LABEL, KIND_LABEL,
  type SizeChart, type SizeChartRequest, type SizeChartDraft, type DraftConfidence,
} from '@/lib/sizeChart'
import { VPageHeader, VCard, VChip, VTH, VTD, VTR, VBtn, Loader, EmptyState } from './vshared'
import ChartEditor from './sizecharts/ChartEditor'
import ChartImport from './sizecharts/ChartImport'
import { useSizeCharts } from './sizecharts/useSizeCharts'

const BLANK: SizeChartRequest = {
  name: '', gender: null, kind: null, measurementType: 'BODY', isDefault: false, rows: [],
}

type View =
  | { mode: 'list' }
  | { mode: 'import' }
  | { mode: 'edit'; chartId?: number; initial: SizeChartRequest; warnings?: string[]; confidence?: DraftConfidence }

export default function SizeCharts() {
  const { charts, loading, error, reload } = useSizeCharts()
  const [view, setView] = useState<View>({ mode: 'list' })
  const [actionError, setActionError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<number | null>(null)

  const toList = () => setView({ mode: 'list' })
  const openDraft = (d: SizeChartDraft) =>
    setView({ mode: 'edit', initial: draftToChart(d), warnings: d.warnings, confidence: d.confidence })

  async function remove(c: SizeChart) {
    if (!confirm(`Größentabelle „${c.name}" wirklich löschen?`)) return
    setDeleting(c.id); setActionError(null)
    try {
      await sizeChartApi.remove(c.id)
      await reload()
    } catch (e) {
      setActionError(sizeChartErrorMessage(e))
    } finally {
      setDeleting(null)
    }
  }

  return (
    <div className="space-y-4">
      <VPageHeader
        eyebrow="Brand Portal"
        title="Größen"
        italicTitle="tabellen"
        joined
        sub="Hinterlege deine eigenen Größentabellen. Kund:innen sehen sie auf der Produktseite. Ohne eigene Tabelle gilt die allgemeine Enunas-Tabelle."
        actions={view.mode === 'list' && (
          <>
            <VBtn onClick={() => setView({ mode: 'import' })}><Sparkles className="w-3.5 h-3.5" /> Mit KI einlesen</VBtn>
            <VBtn variant="primary" onClick={() => setView({ mode: 'edit', initial: BLANK })}><Plus className="w-3.5 h-3.5" /> Neue Tabelle</VBtn>
          </>
        )}
      />

      {view.mode === 'import' && (
        <ChartImport onDraft={openDraft} onManual={() => setView({ mode: 'edit', initial: BLANK })} onCancel={toList} />
      )}

      {view.mode === 'edit' && (
        <ChartEditor
          initial={view.initial}
          chartId={view.chartId}
          warnings={view.warnings}
          confidence={view.confidence}
          onCancel={toList}
          onSaved={async () => { toList(); await reload() }}
        />
      )}

      {view.mode === 'list' && (
        <VCard eyebrow="Deine Tabellen" title={`${charts.length} Größentabelle${charts.length === 1 ? '' : 'n'}`} flush>
          {actionError && <p role="alert" className="px-5 py-3 text-[12px] text-[#8B1E3F]">{actionError}</p>}
          {loading ? <Loader /> : error ? (
            <p role="alert" className="px-5 py-6 text-[12px] text-[#8B1E3F]">{error}</p>
          ) : charts.length === 0 ? (
            <EmptyState message="Noch keine Größentabelle. Lege eine an oder lies deine vorhandene mit KI ein." />
          ) : (
            <table className="w-full">
              <thead>
                <tr><VTH>Name</VTH><VTH>Für</VTH><VTH>Art</VTH><VTH>Maße</VTH><VTH right>Größen</VTH><VTH right>{''}</VTH></tr>
              </thead>
              <tbody>
                {charts.map(c => (
                  <VTR key={c.id}>
                    <VTD>
                      {c.name} {c.isDefault && <VChip tone="purple">Standard</VChip>}
                    </VTD>
                    <VTD>{GENDER_LABEL[c.gender]}</VTD>
                    <VTD>{KIND_LABEL[c.kind]}</VTD>
                    <VTD muted>{c.measurementType === 'GARMENT' ? 'Kleidungsstück' : 'Körper'}</VTD>
                    <VTD right>{c.rows.map(r => r.size).join(', ')}</VTD>
                    <VTD right>
                      <span className="inline-flex gap-1.5">
                        <VBtn sm onClick={() => setView({ mode: 'edit', chartId: c.id, initial: c })}><Pencil className="w-3 h-3" /> Bearbeiten</VBtn>
                        <VBtn sm variant="danger" disabled={deleting === c.id} onClick={() => remove(c)}><Trash2 className="w-3 h-3" /> Löschen</VBtn>
                      </span>
                    </VTD>
                  </VTR>
                ))}
              </tbody>
            </table>
          )}
        </VCard>
      )}
    </div>
  )
}
