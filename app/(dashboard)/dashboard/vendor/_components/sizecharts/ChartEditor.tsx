'use client'

import { useState } from 'react'
import { ArrowDown, ArrowUp, Plus, Trash2, TriangleAlert } from 'lucide-react'
import { sizeChartApi, sizeChartErrorMessage } from '@/lib/api/modules/sizeChartApi'
import {
  validateChart, parseCm, MAX_ROWS, MAX_SIZE_LENGTH,
  GENDER_LABEL, KIND_LABEL, MEASUREMENT_LABEL,
  type SizeChart, type SizeChartRequest, type SizeChartRow, type ChartGender, type ChartKind,
  type MeasurementType, type DraftConfidence,
} from '@/lib/sizeChart'
import { INPUT, LABEL, BTN_PRIMARY, BTN_GHOST } from '../products/constants'

const FONT = { fontFamily: 'var(--font-league-spartan)' }

type CmKey = Exclude<keyof SizeChartRow, 'size' | 'position'>
const COLUMNS: { key: CmKey; label: string }[] = [
  { key: 'chestMin', label: 'Brust von' }, { key: 'chestMax', label: 'bis' },
  { key: 'waistMin', label: 'Taille von' }, { key: 'waistMax', label: 'bis' },
  { key: 'hipsMin', label: 'Hüfte von' }, { key: 'hipsMax', label: 'bis' },
  { key: 'shoulders', label: 'Schulter' }, { key: 'sleeve', label: 'Ärmel' }, { key: 'inseam', label: 'Innenbein' },
]

/** Inputs hold text, so "52," can be typed on the way to "52,5". */
type RowText = { size: string } & Record<CmKey, string>
const toText = (r: SizeChartRow): RowText => {
  const out = { size: r.size } as RowText
  for (const c of COLUMNS) out[c.key] = r[c.key] === null ? '' : String(r[c.key]).replace('.', ',')
  return out
}
const blankRow = (): RowText => toText({
  size: '', position: 0, chestMin: null, chestMax: null, waistMin: null, waistMax: null,
  hipsMin: null, hipsMax: null, shoulders: null, sleeve: null, inseam: null,
})
const fromText = (t: RowText, position: number): SizeChartRow => {
  const out = { size: t.size.trim(), position } as SizeChartRow
  for (const c of COLUMNS) (out[c.key] as number | null) = parseCm(t[c.key])
  return out
}

const CONFIDENCE_COPY: Record<DraftConfidence, string> = {
  high: 'Die KI ist sich sicher. Prüfe die Werte trotzdem kurz.',
  medium: 'Die KI ist sich teilweise unsicher. Bitte prüfe alle Werte.',
  low: 'Die KI ist sich unsicher. Bitte prüfe jeden Wert gegen deine Vorlage.',
}

interface Props {
  initial: SizeChartRequest
  /** Set when changing a saved chart. */
  chartId?: number
  /** From the AI draft; shown above the form until the brand has looked at them. */
  warnings?: string[]
  confidence?: DraftConfidence
  onSaved: (chart: SizeChart) => void
  onCancel: () => void
}

export default function ChartEditor({ initial, chartId, warnings = [], confidence, onSaved, onCancel }: Props) {
  const [name, setName] = useState(initial.name)
  const [gender, setGender] = useState<ChartGender | null>(initial.gender)
  const [kind, setKind] = useState<ChartKind | null>(initial.kind)
  const [measurementType, setMeasurementType] = useState<MeasurementType>(initial.measurementType)
  const [isDefault, setIsDefault] = useState(initial.isDefault)
  const [rows, setRows] = useState<RowText[]>(initial.rows.length ? initial.rows.map(toText) : [blankRow()])
  const [errors, setErrors] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  const setCell = (i: number, key: keyof RowText, value: string) =>
    setRows(rs => rs.map((r, j) => (j === i ? { ...r, [key]: value } : r)))
  const move = (i: number, by: -1 | 1) =>
    setRows(rs => {
      const j = i + by
      if (j < 0 || j >= rs.length) return rs
      const next = [...rs]
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })

  async function save() {
    const chart: SizeChartRequest = {
      name: name.trim(), gender, kind, measurementType, isDefault,
      rows: rows.map((r, i) => fromText(r, i)),
    }
    const problems = validateChart(chart)
    setErrors(problems)
    if (problems.length > 0) return
    setSaving(true)
    try {
      const saved = chartId ? await sizeChartApi.update(chartId, chart) : await sizeChartApi.create(chart)
      onSaved(saved)
    } catch (e) {
      setErrors([sizeChartErrorMessage(e)])
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5 max-w-5xl">
      {(warnings.length > 0 || confidence) && (
        <div className="border border-[#7A5C1E]/30 bg-[#7A5C1E]/5 px-5 py-4" role="status" style={FONT}>
          <p className="flex items-center gap-2 text-[13px] font-semibold text-[#7A5C1E]">
            <TriangleAlert className="w-4 h-4" aria-hidden /> Von der KI vorgeschlagen, noch nicht gespeichert
          </p>
          {confidence && <p className="text-[13px] text-[#2D2D2D] mt-1.5">{CONFIDENCE_COPY[confidence]}</p>}
          {warnings.length > 0 && (
            <ul className="mt-2 list-disc pl-5 text-[13px] text-[#2D2D2D] space-y-0.5">
              {warnings.map(w => <li key={w}>{w}</li>)}
            </ul>
          )}
        </div>
      )}

      <div className="bg-white border border-[#E8E8E8] p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label htmlFor="chart-name" className={LABEL} style={FONT}>Name der Tabelle *</label>
            <input id="chart-name" className={INPUT} value={name} onChange={e => setName(e.target.value)} placeholder="z. B. Oberteile Herren" style={FONT} />
          </div>
          <Choice label="Für *" value={gender} onChange={setGender} options={GENDER_LABEL} />
          <Choice label="Art *" value={kind} onChange={setKind} options={KIND_LABEL} />
          <Choice label="Die Maße beschreiben" value={measurementType} onChange={setMeasurementType} options={MEASUREMENT_LABEL} />
          <label className="flex items-start gap-2.5 text-[13px] text-[#2D2D2D] pt-6 cursor-pointer" style={FONT}>
            <input type="checkbox" checked={isDefault} onChange={e => setIsDefault(e.target.checked)} className="mt-0.5 accent-[#370E4D]" />
            <span>
              Standard für {gender ? GENDER_LABEL[gender] : 'dieses Geschlecht'} / {kind ? KIND_LABEL[kind] : 'diese Art'}
              <span className="block text-[12px] text-[#6B6B6B]">Gilt für alle Produkte ohne eigene Tabelle. Ersetzt den bisherigen Standard.</span>
            </span>
          </label>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[13px]" style={FONT}>
            <caption className="sr-only">Größen und Maße in Zentimetern</caption>
            <thead>
              <tr className="text-left text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B]">
                <th scope="col" className="pb-2 pr-2 font-medium">Größe</th>
                {COLUMNS.map(c => <th key={c.key} scope="col" className="pb-2 pr-2 font-medium whitespace-nowrap">{c.label}</th>)}
                <th scope="col" className="pb-2"><span className="sr-only">Zeile</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-t border-[#F5F5F0]">
                  <td className="py-1.5 pr-2">
                    <input aria-label={`Größe, Zeile ${i + 1}`} className={`${INPUT} !py-1.5 !px-2 min-w-20`} value={r.size} maxLength={MAX_SIZE_LENGTH} onChange={e => setCell(i, 'size', e.target.value)} />
                  </td>
                  {COLUMNS.map(c => (
                    <td key={c.key} className="py-1.5 pr-2">
                      <input
                        aria-label={`${c.label}, Zeile ${i + 1}`}
                        inputMode="decimal"
                        className={`${INPUT} !py-1.5 !px-2 min-w-16 tabular-nums`}
                        value={r[c.key]}
                        onChange={e => setCell(i, c.key, e.target.value)}
                      />
                    </td>
                  ))}
                  <td className="py-1.5 whitespace-nowrap">
                    <button type="button" aria-label={`Zeile ${i + 1} nach oben`} disabled={i === 0} onClick={() => move(i, -1)} className="p-1.5 text-[#6B6B6B] hover:text-[#370E4D] disabled:opacity-30"><ArrowUp className="w-3.5 h-3.5" /></button>
                    <button type="button" aria-label={`Zeile ${i + 1} nach unten`} disabled={i === rows.length - 1} onClick={() => move(i, 1)} className="p-1.5 text-[#6B6B6B] hover:text-[#370E4D] disabled:opacity-30"><ArrowDown className="w-3.5 h-3.5" /></button>
                    <button type="button" aria-label={`Zeile ${i + 1} entfernen`} disabled={rows.length === 1} onClick={() => setRows(rs => rs.filter((_, j) => j !== i))} className="p-1.5 text-[#8B1E3F] hover:opacity-70 disabled:opacity-30"><Trash2 className="w-3.5 h-3.5" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex items-center gap-3">
          <button type="button" className={BTN_GHOST} style={FONT} disabled={rows.length >= MAX_ROWS} onClick={() => setRows(rs => [...rs, blankRow()])}>
            <Plus className="w-3.5 h-3.5" /> Größe hinzufügen
          </button>
          <span className="text-[12px] text-[#6B6B6B]" style={FONT}>
            Maße in cm, zwischen 20 und 250. Oberteile brauchen die Brust, Hosen die Taille. {rows.length}/{MAX_ROWS} Größen.
          </span>
        </div>

        {errors.length > 0 && (
          <ul role="alert" className="border border-[#8B1E3F]/30 bg-[#8B1E3F]/5 px-4 py-3 text-[13px] text-[#8B1E3F] space-y-0.5" style={FONT}>
            {errors.map(e => <li key={e}>{e}</li>)}
          </ul>
        )}

        <div className="flex items-center gap-3 pt-1">
          <button type="button" onClick={save} disabled={saving} className={BTN_PRIMARY} style={{ background: '#370E4D', ...FONT }}>
            {saving ? 'Speichert…' : chartId ? 'Änderungen speichern' : 'Tabelle speichern'}
          </button>
          <button type="button" onClick={onCancel} className={BTN_GHOST} style={FONT}>Abbrechen</button>
        </div>
      </div>
    </div>
  )
}

function Choice<T extends string>({ label, value, onChange, options }: {
  label: string; value: T | null; onChange: (v: T) => void; options: Record<T, string>
}) {
  return (
    <div role="group" aria-label={label}>
      <p className={LABEL} style={FONT}>{label}</p>
      <div className="flex gap-1.5">
        {(Object.keys(options) as T[]).map(k => (
          <button
            key={k}
            type="button"
            aria-pressed={value === k}
            onClick={() => onChange(k)}
            className="flex-1 py-2 px-2 border text-[12px] font-medium transition-colors duration-150"
            style={{
              ...FONT,
              background: value === k ? '#370E4D' : '#fff',
              color: value === k ? '#fff' : '#6B6B6B',
              borderColor: value === k ? '#370E4D' : '#E8E8E8',
            }}
          >{options[k]}</button>
        ))}
      </div>
    </div>
  )
}
