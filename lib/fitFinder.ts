// Passform finden: turns the answers of the fit finder into a size, and holds the size chart.

export const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'] as const
export type FitSize = (typeof SIZES)[number]
export type FitGender = 'women' | 'men'
export type Build = 'slim' | 'balanced' | 'athletic' | 'broad'
/** The product's cut, as the API gives it. */
export type ProductGender = 'UNISEX' | 'MEN' | 'WOMEN' | null
/** Tops are sized by chest and shoulders, trousers and skirts by waist and hips. */
export type GarmentKind = 'top' | 'bottom'

export interface FitInput {
  gender: FitGender
  heightCm: number
  weightKg: number
  build: Build
  /** The five measurements are optional: left out, the size comes from height, weight and build. */
  shouldersCm?: number
  chestCm?: number
  waistCm?: number
  hipsCm?: number
  legCm?: number
  /** The product's cut: picks the chart. Unisex runs like men's sizes. */
  productGender?: ProductGender
  /** Which measurements decide; without it all four count. */
  kind?: GarmentKind
}

export interface FitResult {
  size: FitSize
  /** Set when the body sits on the border of two sizes: [smaller, larger]. */
  between?: [FitSize, FitSize]
  /** Leg length against height: which cut of trousers to look for. Only with a leg measurement. */
  length?: 'short' | 'regular' | 'long'
  /** The chart the size was read from. */
  chart: FitGender
  /** True when no measurement was entered and the body was estimated from height and weight. */
  estimated: boolean
}

/** Body measurements in cm per size, as ranges [from, to]. Shoulders are the width; sleeve is the arm length, shoulder to wrist. */
export type ChartRow = Record<'chest' | 'waist' | 'hips', [number, number]> & { shoulders: number; sleeve: number }

export const SIZE_CHART: Record<FitGender, Record<FitSize, ChartRow>> = {
  men: {
    XS: { chest: [80, 87], waist: [66, 73], hips: [86, 91], shoulders: 40, sleeve: 61 },
    S: { chest: [88, 95], waist: [74, 81], hips: [92, 97], shoulders: 42, sleeve: 62 },
    M: { chest: [96, 103], waist: [82, 89], hips: [98, 103], shoulders: 44, sleeve: 63 },
    L: { chest: [104, 111], waist: [90, 97], hips: [104, 109], shoulders: 46, sleeve: 64 },
    XL: { chest: [112, 119], waist: [98, 105], hips: [110, 115], shoulders: 48, sleeve: 65 },
    XXL: { chest: [120, 127], waist: [106, 113], hips: [116, 121], shoulders: 50, sleeve: 66 },
  },
  women: {
    XS: { chest: [78, 83], waist: [60, 65], hips: [84, 89], shoulders: 36, sleeve: 57 },
    S: { chest: [84, 89], waist: [66, 71], hips: [90, 95], shoulders: 37.5, sleeve: 58 },
    M: { chest: [90, 95], waist: [72, 77], hips: [96, 101], shoulders: 39, sleeve: 59 },
    L: { chest: [96, 101], waist: [78, 83], hips: [102, 107], shoulders: 40.5, sleeve: 60 },
    XL: { chest: [102, 109], waist: [84, 91], hips: [108, 115], shoulders: 42, sleeve: 61 },
    XXL: { chest: [110, 117], waist: [92, 99], hips: [116, 123], shoulders: 43.5, sleeve: 62 },
  },
}

const mid = ([a, b]: [number, number]) => (a + b) / 2

/** Where a value sits on a row of midpoints: 0 is the first size, 5 the last, in between is fractional. */
function position(value: number, mids: number[]): number {
  if (value <= mids[0]) return 0
  const last = mids.length - 1
  if (value >= mids[last]) return last
  for (let i = 0; i < last; i++) {
    if (value <= mids[i + 1]) return i + (value - mids[i]) / (mids[i + 1] - mids[i])
  }
  return last
}

export interface BodyMeasurements { chestCm: number; waistCm: number; hipsCm: number; shouldersCm: number }

/**
 * Reference bodies and how each measurement scales with weight and height:
 * value = ref × (weight / refWeight)^w × (height / refHeight)^h.
 * Girths grow roughly with √(weight / height) (a body as a cylinder of fixed density); the waist
 * takes up more of a weight gain than chest and hips, and a taller body of the same weight is
 * slimmer there. Shoulder width is mostly skeleton, so it follows height.
 */
const BODY_MODEL: Record<FitGender, { heightCm: number; weightKg: number; ref: BodyMeasurements }> = {
  men: { heightCm: 180, weightKg: 78, ref: { chestCm: 99, waistCm: 86, hipsCm: 99, shouldersCm: 44.5 } },
  women: { heightCm: 168, weightKg: 62, ref: { chestCm: 90, waistCm: 73, hipsCm: 98, shouldersCm: 38.5 } },
}
const EXPONENTS: Record<keyof BodyMeasurements, { w: number; h: number }> = {
  chestCm: { w: 0.45, h: -0.35 },
  waistCm: { w: 0.75, h: -0.85 },
  hipsCm: { w: 0.45, h: -0.3 },
  shouldersCm: { w: 0.15, h: 0.45 },
}
/** Same height and weight, different shape: athletic carries it in chest and shoulders, broad all round. */
const BUILD_FACTOR: Record<Build, BodyMeasurements> = {
  slim: { chestCm: 0.98, waistCm: 0.97, hipsCm: 0.98, shouldersCm: 0.97 },
  balanced: { chestCm: 1, waistCm: 1, hipsCm: 1, shouldersCm: 1 },
  athletic: { chestCm: 1.04, waistCm: 0.95, hipsCm: 0.99, shouldersCm: 1.04 },
  broad: { chestCm: 1.03, waistCm: 1.05, hipsCm: 1.02, shouldersCm: 1.03 },
}

export function estimateBody(gender: FitGender, heightCm: number, weightKg: number, build: Build): BodyMeasurements {
  const model = BODY_MODEL[gender]
  const wr = weightKg / model.weightKg
  const hr = heightCm / model.heightCm
  const out = {} as BodyMeasurements
  for (const k of Object.keys(EXPONENTS) as (keyof BodyMeasurements)[]) {
    out[k] = model.ref[k] * wr ** EXPONENTS[k].w * hr ** EXPONENTS[k].h * BUILD_FACTOR[build][k]
  }
  return out
}

/** Men's and women's products have their own chart; unisex runs like men's sizes. */
export function chartFor(body: FitGender, product?: ProductGender): FitGender {
  if (product === 'MEN' || product === 'UNISEX') return 'men'
  if (product === 'WOMEN') return 'women'
  return body
}

const TOP_WORDS = /jacke|jacket|parka|mantel|coat|blazer|weste|vest|hemd|shirt|\btop\b|pullover|sweater|hoodie|bomber|kleid|dress/i
const BOTTOM_WORDS = /hose|pant|trouser|jeans|shorts|rock\b|skirt|legging|jogger|chino|culotte/i

/** Trousers and skirts from the product's name or category; everything else is sized as a top. */
export function garmentKind(category: string | null | undefined, name: string | null | undefined): GarmentKind {
  const text = `${name ?? ''} ${category ?? ''}`
  if (TOP_WORDS.test(name ?? '')) return 'top'
  return BOTTOM_WORDS.test(text) ? 'bottom' : 'top'
}

const WEIGHTS: Record<GarmentKind | 'all', Partial<Record<keyof BodyMeasurements, number>>> = {
  top: { chestCm: 0.45, shouldersCm: 0.3, waistCm: 0.25 },
  bottom: { waistCm: 0.5, hipsCm: 0.5 },
  all: { chestCm: 0.35, waistCm: 0.25, hipsCm: 0.2, shouldersCm: 0.2 },
}

export function recommendSize(input: FitInput): FitResult {
  const chart = chartFor(input.gender, input.productGender)
  const rows = SIZES.map(s => SIZE_CHART[chart][s])
  const pick: Record<keyof BodyMeasurements, (r: ChartRow) => number> = {
    chestCm: r => mid(r.chest),
    waistCm: r => mid(r.waist),
    hipsCm: r => mid(r.hips),
    shouldersCm: r => r.shoulders,
  }

  // Entered measurements are compared with the chart as they are; with none, the body is estimated.
  const entered: Partial<BodyMeasurements> = {}
  for (const k of Object.keys(pick) as (keyof BodyMeasurements)[]) {
    if (input[k] !== undefined) entered[k] = input[k]
  }
  const estimated = Object.keys(entered).length === 0
  const body: Partial<BodyMeasurements> = estimated
    ? estimateBody(input.gender, input.heightCm, input.weightKg, input.build)
    : entered

  // Each measurement's place on the chart, weighted for the garment. If none of the garment's
  // measurements were entered, every entered one counts.
  let parts = Object.entries(WEIGHTS[input.kind ?? 'all'])
    .filter(([k]) => body[k as keyof BodyMeasurements] !== undefined)
    .map(([k, w]) => [w as number, position(body[k as keyof BodyMeasurements]!, rows.map(pick[k as keyof BodyMeasurements]))])
  if (parts.length === 0) {
    parts = Object.entries(WEIGHTS.all)
      .filter(([k]) => body[k as keyof BodyMeasurements] !== undefined)
      .map(([k, w]) => [w as number, position(body[k as keyof BodyMeasurements]!, rows.map(pick[k as keyof BodyMeasurements]))])
  }
  // A garment has to fit its tightest point: halfway between the average and the largest.
  const total = parts.reduce((sum, [w]) => sum + w, 0)
  const mean = parts.reduce((sum, [w, v]) => sum + w * v, 0) / total
  const largest = Math.max(...parts.map(([, v]) => v))
  const score = Math.min(SIZES.length - 1, Math.max(0, (mean + largest) / 2))

  const size = SIZES[Math.round(score)]
  const lower = Math.floor(score)
  const frac = score - lower
  const between: FitResult['between'] =
    frac >= 0.35 && frac <= 0.65 && lower < SIZES.length - 1 ? [SIZES[lower], SIZES[lower + 1]] : undefined

  let length: FitResult['length']
  if (input.legCm !== undefined) {
    const ratio = input.legCm / input.heightCm
    length = ratio < 0.43 ? 'short' : ratio > 0.48 ? 'long' : 'regular'
  }

  return { size, between, length, chart, estimated }
}

/** Accepts "100,5" as well as "100.5"; anything else is NaN. */
export function toNumber(text: string): number {
  const t = text.trim().replace(',', '.')
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN
}

const within = (text: string, min: number, max: number) => {
  const n = toNumber(text)
  return n >= min && n <= max
}

export function bodyStepValid(height: string, weight: string): boolean {
  return within(height, 140, 220) && within(weight, 35, 200)
}

export interface MeasurementTexts { shoulders: string; chest: string; waist: string; hips: string; leg: string }

const blank = (t: string) => t.trim() === ''

/** An empty field is a skipped measurement: undefined. */
export function toOptionalNumber(text: string): number | undefined {
  return blank(text) ? undefined : toNumber(text)
}

/** Every field that was filled in is plausible; empty fields are fine (the step can be skipped). */
export function measurementsValid(m: MeasurementTexts): boolean {
  const ok = (t: string, min: number, max: number) => blank(t) || within(t, min, max)
  return ok(m.shoulders, 30, 65) && ok(m.chest, 60, 150) && ok(m.waist, 50, 140) && ok(m.hips, 60, 150) && ok(m.leg, 60, 110)
}

export function hasMeasurements(m: MeasurementTexts): boolean {
  return Object.values(m).some(t => !blank(t))
}

/** The product's size for a chart row, if it can go in the cart now (sold in it, not sold out). */
export function addableSize(chartSize: string, offered: { size: string; unavailable: boolean }[]): string | undefined {
  const hit = offered.find(o => o.size.toUpperCase() === chartSize.toUpperCase())
  return hit && !hit.unavailable ? hit.size : undefined
}
