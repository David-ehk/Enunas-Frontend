'use client'

import { chartsForProduct, FIT_LABEL, KIND_LABEL, GENDER_LABEL, type ChartKind, type ProductFit } from '@/lib/sizeChart'
import { useSizeCharts } from '../sizecharts/useSizeCharts'
import { INPUT, LABEL } from './constants'

const FONT = { fontFamily: 'var(--font-league-spartan)' }

export interface FitValue {
  garmentKind: ChartKind
  fit: ProductFit
  /** The chart attached to this product; null means: the brand default applies. */
  sizeChartId: number | null
}

interface Props {
  gender: string
  value: FitValue
  onChange: (patch: Partial<FitValue>) => void
}

function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: Record<T, string>; onChange: (v: T) => void
}) {
  return (
    <div role="group" aria-label={label}>
      <p className={LABEL} style={FONT}>{label}</p>
      <div className="flex gap-1.5">
        {(Object.keys(options) as T[]).map(k => (
          <button
            key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}
            className="flex-1 py-2 px-2 border text-[11px] font-medium transition-colors duration-150"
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

/** Garment kind, fit and size chart of a product, as the size guide on the product page needs them. */
export default function FitFields({ gender, value, onChange }: Props) {
  const { charts, loading, error } = useSizeCharts()
  const offered = chartsForProduct(charts, value.garmentKind, gender)
  // A saved choice that no longer matches kind or gender stays visible instead of silently changing.
  const attached = charts.find(c => c.id === value.sizeChartId)
  const options = attached && !offered.includes(attached) ? [attached, ...offered] : offered

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Segmented
          label="Art des Kleidungsstücks" value={value.garmentKind} options={KIND_LABEL}
          onChange={garmentKind => onChange({ garmentKind, sizeChartId: null })}
        />
        <Segmented label="Passform" value={value.fit} options={FIT_LABEL} onChange={fit => onChange({ fit })} />
      </div>
      <div>
        <label htmlFor="product-size-chart" className={LABEL} style={FONT}>Größentabelle</label>
        <select
          id="product-size-chart" className={INPUT} style={FONT} disabled={loading}
          value={value.sizeChartId ?? ''}
          onChange={e => onChange({ sizeChartId: e.target.value ? Number(e.target.value) : null })}
        >
          <option value="">Standard der Marke (sonst allgemeine Tabelle)</option>
          {options.map(c => (
            <option key={c.id} value={c.id}>{c.name} · {GENDER_LABEL[c.gender]}{c.isDefault ? ' · Standard' : ''}</option>
          ))}
        </select>
        {error && <p className="text-[11px] text-[#8B1E3F] mt-1" style={FONT}>{error}</p>}
        {!loading && !error && options.length === 0 && (
          <p className="text-[11px] text-[#6B6B6B] mt-1" style={FONT}>
            Noch keine passende Tabelle. Lege sie unter „Größentabellen“ an. Bis dahin gilt die allgemeine Tabelle.
          </p>
        )}
      </div>
    </div>
  )
}
