'use client'

import { useState } from 'react'
import SizeGuideSheet from './SizeGuideSheet'
import FitFinderSheet from './FitFinderSheet'
import type { GarmentKind, ProductGender } from '@/lib/fitFinder'
import type { SizeChart, ProductFit } from '@/lib/sizeChart'

const linkClass = `
  font-league-spartan text-[12px] tracking-[0.08em]
  text-enunas-black
  border-b border-enunas-black
  pb-0.5
  transition-colors duration-200
  hover:text-enunas-purple hover:border-enunas-purple
  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-enunas-purple
`

interface SizeGuideRowProps {
  sizes: string[]
  onSelectSize: (size: string) => void
  productGender: ProductGender
  kind: GarmentKind
  /** The sizes in the selected colour, for adding a row of the size table to the cart. */
  offered: { size: string; unavailable: boolean }[]
  onAddToCart: (size: string) => void
  chart?: SizeChart | null
  fit?: ProductFit | null
}

export default function SizeGuideRow({ sizes, onSelectSize, productGender, kind, offered, onAddToCart, chart, fit }: SizeGuideRowProps) {
  const [guideOpen, setGuideOpen] = useState(false)
  const [fitOpen, setFitOpen] = useState(false)

  return (
    <>
      <div className="flex justify-between items-baseline w-full max-w-[460px] lg:max-w-[540px] lg:px-4 mb-[18px]">
        <button type="button" aria-haspopup="dialog" onClick={() => setGuideOpen(true)} className={linkClass}>
          Größentabelle
        </button>
        <button type="button" aria-haspopup="dialog" onClick={() => setFitOpen(true)} className={linkClass}>
          Passform entdecken
        </button>
      </div>
      <SizeGuideSheet open={guideOpen} onOpenChange={setGuideOpen} productGender={productGender} kind={kind} offered={offered} onAddToCart={onAddToCart} chart={chart} fit={fit} />
      <FitFinderSheet open={fitOpen} onOpenChange={setFitOpen} sizes={sizes} onSelectSize={onSelectSize} productGender={productGender} kind={kind} />
    </>
  )
}
