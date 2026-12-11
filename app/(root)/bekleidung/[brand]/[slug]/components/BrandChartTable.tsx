import { addableSize } from '@/lib/fitFinder'
import { shownColumns, formatRange, COLUMN_LABEL, FIT_LABEL, type SizeChart, type SizeChartRow, type ChartColumn, type ProductFit } from '@/lib/sizeChart'
import { cn } from '@/lib/utils'

const CELL: Record<ChartColumn, (r: SizeChartRow) => string> = {
  chest: r => formatRange(r.chestMin, r.chestMax),
  waist: r => formatRange(r.waistMin, r.waistMax),
  hips: r => formatRange(r.hipsMin, r.hipsMax),
  shoulders: r => formatRange(r.shoulders, r.shoulders),
  sleeve: r => formatRange(r.sleeve, r.sleeve),
  inseam: r => formatRange(r.inseam, r.inseam),
}

const FIT_NOTE: Record<ProductFit, string | null> = {
  SLIM: 'Schmaler Schnitt: fällt enger aus. Liegst du zwischen zwei Größen, nimm die größere.',
  REGULAR: null,
  OVERSIZED: 'Oversized-Schnitt: fällt bewusst weit aus. Für einen normalen Sitz nimm eine Größe kleiner.',
}

interface Props {
  chart: SizeChart
  fit?: ProductFit | null
  /** The product's sizes in the selected colour, to put a row straight in the cart. */
  offered: { size: string; unavailable: boolean }[]
  onAdd: (size: string) => void
}

/** The brand's own size chart, as the product page shows it. */
export default function BrandChartTable({ chart, fit, offered, onAdd }: Props) {
  const rows = [...chart.rows].sort((a, b) => a.position - b.position)
  const columns = shownColumns(rows)
  const garment = chart.measurementType === 'GARMENT'

  return (
    <>
      <p className="pt-4 text-[11px] uppercase tracking-[0.12em] text-enunas-gray-dark">{chart.name}</p>
      <div className="overflow-x-auto">
        <table className="mt-3 w-full text-center text-[13px] tabular-nums text-enunas-black">
          <caption className="sr-only">{garment ? 'Maße des Kleidungsstücks in Zentimetern' : 'Körpermaße in Zentimetern'}</caption>
          <thead>
            <tr className="text-[10px] uppercase tracking-[0.12em] text-enunas-gray-dark">
              <th scope="col" className="pb-3 pl-2 text-left font-normal">Größe</th>
              {columns.map(c => <th key={c} scope="col" className="pb-3 font-normal">{COLUMN_LABEL[c]}</th>)}
              <th scope="col" className="w-11 pb-3"><span className="sr-only">Warenkorb</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => {
              const cartSize = addableSize(r.size, offered)
              return (
                <tr
                  key={r.size}
                  className={cn(
                    'group border-t border-enunas-black/10 transition-colors duration-300 ease-out-expo',
                    cartSize && 'cursor-pointer hover:bg-enunas-purple-muted focus-within:bg-enunas-purple-muted',
                  )}
                  onClick={cartSize ? () => onAdd(cartSize) : undefined}
                >
                  <th scope="row" className="py-2 pl-2 text-left text-[14px] font-medium">{r.size}</th>
                  {columns.map(c => <td key={c} className="py-2">{CELL[c](r)}</td>)}
                  <td className="w-11 py-1 text-right">
                    {cartSize && (
                      <button
                        type="button"
                        aria-label={`Größe ${cartSize} in den Warenkorb`}
                        onClick={e => { e.stopPropagation(); onAdd(cartSize) }}
                        className="ml-auto flex h-11 w-11 items-center justify-center text-enunas-purple transition-opacity duration-300 ease-out-expo md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-enunas-purple"
                      >
                        <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                          <path d="M4 7h12l-1 10H5z" />
                          <path d="M7.5 7V5.5a2.5 2.5 0 0 1 5 0V7" />
                          <path d="M10 10v4M8 12h4" />
                        </svg>
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="pt-4 text-[12px] leading-relaxed text-enunas-gray-dark">
        {garment
          ? 'Maße des Kleidungsstücks in cm, flach gemessen. Lege ein passendes Teil daneben, um zu vergleichen.'
          : 'Körpermaße in cm, nicht die Maße des Kleidungsstücks. Liegst du zwischen zwei Größen, nimm die größere für einen lockeren Sitz.'}
        {fit && FIT_NOTE[fit] && ` ${FIT_NOTE[fit]}`}
        {fit && fit !== 'REGULAR' && <span className="sr-only"> Passform: {FIT_LABEL[fit]}.</span>}
      </p>
    </>
  )
}
