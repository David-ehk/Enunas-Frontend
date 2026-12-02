'use client'

import { useState, type ReactNode } from 'react'
import InfoSheet from '@/components/InfoSheet'
import {
  recommendSize, bodyStepValid, measurementsValid, hasMeasurements, toNumber, toOptionalNumber,
  type Build, type FitGender, type FitResult, type MeasurementTexts, type GarmentKind, type ProductGender,
} from '@/lib/fitFinder'
import { cn } from '@/lib/utils'

interface FitFinderSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The sizes this product comes in, to offer the recommended one. */
  sizes: string[]
  onSelectSize: (size: string) => void
  /** The product's cut: picks the chart (unisex runs like men's sizes). */
  productGender: ProductGender
  /** Tops are sized by chest and shoulders, trousers by waist and hips. */
  kind: GarmentKind
}

const BUILDS: { value: Build; label: string; hint: string }[] = [
  { value: 'slim', label: 'Schlank', hint: 'Schmale Schultern, wenig Umfang' },
  { value: 'balanced', label: 'Ausgewogen', hint: 'Schultern, Taille und Hüfte im Gleichgewicht' },
  { value: 'athletic', label: 'Athletisch', hint: 'Breite Schultern, schmalere Taille' },
  { value: 'broad', label: 'Kräftig', hint: 'Voller Oberkörper und Taille' },
]

const LENGTH_NOTE = {
  short: 'Deine Beine sind eher kurz: Bei Hosen passt oft eine kürzere Länge besser.',
  regular: 'Deine Beinlänge liegt im Standard.',
  long: 'Deine Beine sind eher lang: Bei Hosen lohnt sich eine längere Länge.',
}

/** When the product's cut is read from the other chart than the body's, say so. */
function chartNote(gender: FitGender, product: ProductGender): string | null {
  if (product === 'UNISEX') return 'Unisex-Schnitt: berechnet nach der Herren-Größentabelle.'
  if (product === 'MEN' && gender === 'women') return 'Herrenschnitt: berechnet nach der Herren-Größentabelle.'
  if (product === 'WOMEN' && gender === 'men') return 'Damenschnitt: berechnet nach der Damen-Größentabelle.'
  return null
}

const primaryBtn = 'group relative w-full overflow-hidden bg-enunas-purple py-4 text-lg tracking-[0.04em] text-white transition-[background-color,opacity] duration-300 ease-out-expo hover:bg-enunas-purple-dark disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-enunas-purple'

function PrimaryButton({ children, disabled, onClick }: { children: ReactNode; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className={primaryBtn} style={{ fontFamily: 'var(--font-Cormorant-Garamond)' }}>
      <span aria-hidden className="absolute left-1/2 top-[10%] h-px w-full -translate-x-1/2 bg-white/70 transition-all duration-500 ease-out-expo group-hover:w-[75%]" />
      <span className="relative z-10">{children}</span>
      <span aria-hidden className="absolute bottom-[10%] left-1/2 h-px w-full -translate-x-1/2 bg-white/70 transition-all duration-500 ease-out-expo group-hover:w-[75%]" />
    </button>
  )
}

function Field({ id, label, unit, value, onChange }: { id: string; label: string; unit: string; value: string; onChange: (v: string) => void }) {
  return (
    <label htmlFor={id} className="flex items-baseline justify-between gap-4">
      <span className="text-[11px] uppercase tracking-[0.12em] text-enunas-gray-dark">{label}</span>
      <span className="flex w-28 items-baseline border-b border-enunas-black/30 transition-colors duration-300 ease-out-expo focus-within:border-enunas-purple">
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          value={value}
          onChange={e => onChange(e.target.value)}
          className="w-full bg-transparent py-1 text-right text-base tabular-nums text-enunas-black outline-none"
        />
        <span className="pl-1.5 text-[12px] text-enunas-gray-medium">{unit}</span>
      </span>
    </label>
  )
}

function SliderField({ id, label, unit, min, max, value, onChange }: { id: string; label: string; unit: string; min: number; max: number; value: string; onChange: (v: string) => void }) {
  const n = toNumber(value)
  const shown = Number.isNaN(n) ? min : Math.min(max, Math.max(min, n))
  return (
    <div>
      <label htmlFor={id} className="flex items-baseline justify-between gap-4">
        <span className="text-[11px] uppercase tracking-[0.12em] text-enunas-gray-dark">{label}</span>
        <span className="flex w-24 items-baseline border-b border-enunas-black/30 transition-colors duration-300 ease-out-expo focus-within:border-enunas-purple">
          <input
            id={id}
            inputMode="decimal"
            autoComplete="off"
            value={value}
            onChange={e => onChange(e.target.value)}
            className="w-full bg-transparent py-1 text-right text-base tabular-nums text-enunas-black outline-none"
          />
          <span className="pl-1.5 text-[12px] text-enunas-gray-medium">{unit}</span>
        </span>
      </label>
      <input
        type="range"
        aria-label={`${label} per Regler`}
        min={min}
        max={max}
        step={1}
        value={shown}
        onChange={e => onChange(e.target.value)}
        className="fit-range mt-3 w-full"
      />
      <div className="mt-1 flex justify-between text-[11px] tabular-nums text-enunas-gray-medium" aria-hidden>
        <span>{min}</span><span>{max}</span>
      </div>
    </div>
  )
}

function FigureIcon({ gender }: { gender: FitGender }) {
  return (
    <svg width="44" height="64" viewBox="0 0 44 64" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="22" cy="9" r="6" />
      {gender === 'women' ? (
        <path d="M15 20h14l3 14-5 2 6 24H11l6-24-5-2z" />
      ) : (
        <path d="M12 20h20l2 20h-5v20h-6V44h-2v16h-6V40h-5z" />
      )}
    </svg>
  )
}

const optionBtn = 'w-full border border-enunas-gray-light bg-white/60 px-5 py-4 text-left transition-colors duration-300 ease-out-expo hover:border-enunas-purple focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-enunas-purple'

export default function FitFinderSheet({ open, onOpenChange, ...body }: FitFinderSheetProps) {
  return (
    <InfoSheet open={open} onOpenChange={onOpenChange} title="Passform entdecken">
      <FitBody {...body} onDone={() => onOpenChange(false)} />
    </InfoSheet>
  )
}

// Mounted with the sheet, so every opening starts on the first question.
function FitBody({ sizes, onSelectSize, productGender, kind, onDone }: Omit<FitFinderSheetProps, 'open' | 'onOpenChange'> & { onDone: () => void }) {
  const [step, setStep] = useState(0)
  const [gender, setGender] = useState<FitGender>('women')
  const [height, setHeight] = useState('')
  const [weight, setWeight] = useState('')
  const [build, setBuild] = useState<Build>('balanced')
  const [m, setM] = useState<MeasurementTexts>({ shoulders: '', chest: '', waist: '', hips: '', leg: '' })
  const [result, setResult] = useState<FitResult | null>(null)

  const setMeasure = (k: keyof MeasurementTexts) => (v: string) => setM(prev => ({ ...prev, [k]: v }))
  const matching = result ? sizes.find(s => s.toUpperCase() === result.size) : undefined

  const finish = (withMeasurements: boolean) => {
    setResult(recommendSize({
      gender, build, productGender, kind,
      heightCm: toNumber(height), weightKg: toNumber(weight),
      ...(withMeasurements && {
        shouldersCm: toOptionalNumber(m.shoulders), chestCm: toOptionalNumber(m.chest),
        waistCm: toOptionalNumber(m.waist), hipsCm: toOptionalNumber(m.hips), legCm: toOptionalNumber(m.leg),
      }),
    }))
    setStep(4)
  }

  return (
    <div className="pt-4">
      {step < 4 && (
        <div className="mb-5 flex items-center justify-between text-[11px] uppercase tracking-[0.12em] text-enunas-gray-medium">
          {step > 0 ? (
            <button type="button" onClick={() => setStep(step - 1)} className="-ml-1 flex min-h-11 items-center gap-1.5 px-1 text-enunas-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-enunas-purple">
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M10 3L5 8l5 5" /></svg>
              Zurück
            </button>
          ) : <span />}
          <span aria-live="polite">{step + 1} / 4</span>
        </div>
      )}

      <div key={step} className="animate-fade-in">
        {step === 0 && (
          <>
            <h3 className="mb-5 text-2xl font-light text-enunas-black" style={{ fontFamily: 'var(--font-Cormorant-Garamond)' }}>Für wen suchst du die Passform?</h3>
            <div className="grid grid-cols-2 gap-3">
              {([['women', 'Frau'], ['men', 'Mann']] as const).map(([g, label]) => (
                <button
                  key={g}
                  type="button"
                  className={cn(optionBtn, 'flex flex-col items-center gap-3 py-6 text-[13px] uppercase tracking-[0.12em] text-enunas-black')}
                  onClick={() => {
                    if (g !== gender || !height) { setHeight(g === 'women' ? '168' : '180'); setWeight(g === 'women' ? '60' : '78') }
                    setGender(g); setStep(1)
                  }}
                >
                  <FigureIcon gender={g} />
                  {label}
                </button>
              ))}
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <h3 className="mb-6 text-2xl font-light text-enunas-black" style={{ fontFamily: 'var(--font-Cormorant-Garamond)' }}>Wie groß bist du und wie viel wiegst du?</h3>
            <div className="mb-7 space-y-7">
              <SliderField id="fit-height" label="Körpergröße" unit="cm" min={140} max={220} value={height} onChange={setHeight} />
              <SliderField id="fit-weight" label="Gewicht" unit="kg" min={35} max={200} value={weight} onChange={setWeight} />
            </div>
            <PrimaryButton disabled={!bodyStepValid(height, weight)} onClick={() => setStep(2)}>Weiter</PrimaryButton>
          </>
        )}

        {step === 2 && (
          <>
            <h3 className="mb-5 text-2xl font-light text-enunas-black" style={{ fontFamily: 'var(--font-Cormorant-Garamond)' }}>Welche Statur beschreibt dich am besten?</h3>
            <div className="space-y-3">
              {BUILDS.map(b => (
                <button key={b.value} type="button" className={optionBtn} onClick={() => { setBuild(b.value); setStep(3) }}>
                  <span className="block text-[15px] text-enunas-black">{b.label}</span>
                  <span className="mt-0.5 block text-[12px] text-enunas-gray-medium">{b.hint}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <h3 className="mb-5 text-2xl font-light text-enunas-black" style={{ fontFamily: 'var(--font-Cormorant-Garamond)' }}>Deine Maße</h3>
            <p className="-mt-3 mb-5 text-[13px] leading-relaxed text-enunas-gray-dark">Optional: Mit deinen Maßen vergleichen wir direkt mit der Größentabelle.</p>
            <div className="mb-6 space-y-4">
              <Field id="fit-shoulders" label="Schulterbreite" unit="cm" value={m.shoulders} onChange={setMeasure('shoulders')} />
              <Field id="fit-chest" label="Brustumfang" unit="cm" value={m.chest} onChange={setMeasure('chest')} />
              <Field id="fit-waist" label="Taillenumfang" unit="cm" value={m.waist} onChange={setMeasure('waist')} />
              <Field id="fit-hips" label="Hüftumfang" unit="cm" value={m.hips} onChange={setMeasure('hips')} />
              <Field id="fit-leg" label="Beinlänge innen" unit="cm" value={m.leg} onChange={setMeasure('leg')} />
            </div>
            <PrimaryButton disabled={!hasMeasurements(m) || !measurementsValid(m)} onClick={() => finish(true)}>Größe finden</PrimaryButton>
            <button type="button" onClick={() => finish(false)} className="mt-3 w-full min-h-11 px-2 text-center text-[12px] uppercase leading-snug tracking-[0.12em] text-enunas-black underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-enunas-purple">
              Überspringen und ohne genaue Maße schätzen
            </button>
          </>
        )}

        {step === 4 && result && (
          <div className="text-center">
            <p className="text-[11px] uppercase tracking-[0.15em] text-enunas-gray-dark">Deine Empfehlung</p>
            <p className="my-3 text-[72px] font-light leading-none text-enunas-purple" style={{ fontFamily: 'var(--font-Cormorant-Garamond)' }}>{result.size}</p>
            {chartNote(gender, productGender) && (
              <p className="mb-2 text-[13px] leading-relaxed text-enunas-black">{chartNote(gender, productGender)}</p>
            )}
            {result.between && (
              <p className="mb-2 text-[13px] leading-relaxed text-enunas-black">
                Du liegst zwischen {result.between[0]} und {result.between[1]}. Für einen lockeren Sitz nimm {result.between[1]}.
              </p>
            )}
            {result.length && <p className="text-[13px] leading-relaxed text-enunas-gray-dark">{LENGTH_NOTE[result.length]}</p>}
            {result.estimated && (
              <p className="text-[13px] leading-relaxed text-enunas-gray-dark">Geschätzt aus Größe, Gewicht und Statur. Mit deinen Maßen wird es genauer.</p>
            )}
            <div className="mt-6" />
            {matching ? (
              <PrimaryButton onClick={() => { onSelectSize(matching); onDone() }}>Größe {matching} wählen</PrimaryButton>
            ) : (
              <p className="mb-2 text-[12px] text-enunas-gray-medium">Diesen Artikel gibt es in dieser Größe nicht.</p>
            )}
            <button type="button" onClick={() => { setResult(null); setStep(0) }} className="mt-4 min-h-11 text-[12px] uppercase tracking-[0.12em] text-enunas-black underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-enunas-purple">
              Von vorn beginnen
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
