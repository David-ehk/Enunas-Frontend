'use client'

import { useState } from 'react'
import InfoSheet from '@/components/InfoSheet'
import {
  SIZES, SIZE_CHART, chartFor, addableSize,
  type ChartRow, type FitGender, type FitSize, type GarmentKind, type ProductGender,
} from '@/lib/fitFinder'
import { cn } from '@/lib/utils'
import type { SizeChart, ProductFit } from '@/lib/sizeChart'
import BrandChartTable from './BrandChartTable'

const range = ([a, b]: [number, number]) => `${a}–${b}`

/** The measurements that decide the garment: tops by the upper body, trousers by waist and hips. */
const COLUMNS: Record<GarmentKind, { label: string; value: (r: ChartRow) => string }[]> = {
  top: [
    { label: 'Schulter', value: r => String(r.shoulders) },
    { label: 'Brust', value: r => range(r.chest) },
    { label: 'Taille', value: r => range(r.waist) },
    { label: 'Ärmel', value: r => String(r.sleeve) },
  ],
  bottom: [
    { label: 'Taille', value: r => range(r.waist) },
    { label: 'Hüfte', value: r => range(r.hips) },
  ],
}

interface SizeGuideSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  productGender: ProductGender
  kind: GarmentKind
  /** The product's sizes in the selected colour, to put a row straight in the cart. */
  offered: { size: string; unavailable: boolean }[]
  onAddToCart: (size: string) => void
  /** The brand's chart for this product. Without one, the general Enunas chart is shown. */
  chart?: SizeChart | null
  fit?: ProductFit | null
}

export default function SizeGuideSheet({ open, onOpenChange, productGender, kind, offered, onAddToCart, chart: brandChart, fit }: SizeGuideSheetProps) {
  // Opens on the product's own chart; unisex runs like men's sizes.
  const ownChart = productGender ? chartFor('women', productGender) : null
  const [gender, setGender] = useState<FitGender>(() => ownChart ?? 'women')
  const chart = SIZE_CHART[gender]
  // The product's M is the M of its own chart only; the other tab is for comparing.
  const canAdd = ownChart === null || gender === ownChart
  const columns = COLUMNS[kind]

  const add = (size: string) => {
    onOpenChange(false)
    onAddToCart(size)
  }

  if (brandChart) {
    return (
      <InfoSheet open={open} onOpenChange={onOpenChange} title="Größentabelle">
        <BrandChartTable chart={brandChart} fit={fit} offered={offered} onAdd={add} />
      </InfoSheet>
    )
  }

  return (
    <InfoSheet open={open} onOpenChange={onOpenChange} title="Größentabelle">
      <div className="pt-4" role="group" aria-label="Damen oder Herren">
        <div className="grid grid-cols-2 border border-enunas-gray-light">
          {(['women', 'men'] as const).map(g => (
            <button
              key={g}
              type="button"
              aria-pressed={gender === g}
              onClick={() => setGender(g)}
              className={cn(
                'py-3 text-[12px] uppercase tracking-[0.12em] transition-colors duration-300 ease-out-expo focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-enunas-purple',
                gender === g ? 'bg-enunas-purple text-white' : 'text-enunas-black hover:bg-enunas-purple-muted',
              )}
            >
              {g === 'women' ? 'Damen' : 'Herren'}
            </button>
          ))}
        </div>
      </div>

      <table className="mt-5 w-full text-center text-[13px] tabular-nums text-enunas-black">
        <caption className="sr-only">Körpermaße in Zentimetern</caption>
        <thead>
          <tr className="text-[10px] uppercase tracking-[0.12em] text-enunas-gray-dark">
            <th scope="col" className="pb-3 pl-2 text-left font-normal">Größe</th>
            {columns.map(c => <th key={c.label} scope="col" className="pb-3 font-normal">{c.label}</th>)}
            <th scope="col" className="w-11 pb-3"><span className="sr-only">Warenkorb</span></th>
          </tr>
        </thead>
        <tbody>
          {SIZES.map((s: FitSize) => {
            const cartSize = canAdd ? addableSize(s, offered) : undefined
            return (
              <tr
                key={s}
                className={cn(
                  'group border-t border-enunas-black/10 transition-colors duration-300 ease-out-expo',
                  cartSize && 'cursor-pointer hover:bg-enunas-purple-muted focus-within:bg-enunas-purple-muted',
                )}
                onClick={cartSize ? () => add(cartSize) : undefined}
              >
                <th scope="row" className="py-2 pl-2 text-left text-[14px] font-medium">{s}</th>
                {columns.map(c => <td key={c.label} className="py-2">{c.value(chart[s])}</td>)}
                <td className="w-11 py-1 text-right">
                  {cartSize && (
                    <button
                      type="button"
                      aria-label={`Größe ${cartSize} in den Warenkorb`}
                      onClick={e => { e.stopPropagation(); add(cartSize) }}
                      className="ml-auto flex h-11 w-11 items-center justify-center text-enunas-purple transition-opacity duration-300 ease-out-expo md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-enunas-purple"
                    >
                      {/* A bag with a plus: add this size. */}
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
      <p className="pt-4 text-[12px] leading-relaxed text-enunas-gray-dark">
        {productGender === 'UNISEX' && 'Unisex-Schnitt: fällt wie Herrengrößen aus. '}
        Körpermaße in cm, nicht die Maße des Kleidungsstücks. Liegst du zwischen zwei Größen, nimm die größere für einen lockeren Sitz.
        {!canAdd && ' In den Warenkorb legst du aus der Tabelle dieses Artikels.'}
      </p>
    </InfoSheet>
  )
}
