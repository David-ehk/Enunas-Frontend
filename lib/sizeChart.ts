// Size charts a brand maintains, and the rules the backend enforces on them. The checks here run
// before a request goes out; the backend stays the authority.

export type ChartGender = 'MEN' | 'WOMEN' | 'UNISEX'
export type ChartKind = 'TOP' | 'BOTTOM'
/** BODY: the wearer's measurements. GARMENT: the piece itself, laid flat. */
export type MeasurementType = 'BODY' | 'GARMENT'
export type ProductFit = 'SLIM' | 'REGULAR' | 'OVERSIZED'
export type DraftConfidence = 'high' | 'medium' | 'low'

/** All values in cm. */
export interface SizeChartRow {
  size: string
  position: number
  chestMin: number | null
  chestMax: number | null
  waistMin: number | null
  waistMax: number | null
  hipsMin: number | null
  hipsMax: number | null
  shoulders: number | null
  sleeve: number | null
  inseam: number | null
}

/** What gets sent. gender and kind are null only while a draft is still being completed. */
export interface SizeChartRequest {
  name: string
  gender: ChartGender | null
  kind: ChartKind | null
  measurementType: MeasurementType
  isDefault: boolean
  rows: SizeChartRow[]
}

export interface SizeChart extends SizeChartRequest {
  id: number
  brandId: number
  gender: ChartGender
  kind: ChartKind
}

/** The AI's reading of an uploaded size guide. Nothing is saved until the brand posts it as a chart. */
export interface SizeChartDraft {
  name: string | null
  gender: ChartGender | null
  kind: ChartKind | null
  measurementType: MeasurementType
  rows: SizeChartRow[]
  warnings: string[]
  confidence: DraftConfidence
}

export interface ProductSuggestion { name: string; description: string }

export const MAX_ROWS = 15
export const MAX_SIZE_LENGTH = 20
export const MIN_CM = 20
export const MAX_CM = 250

export const GENDER_LABEL: Record<ChartGender, string> = { MEN: 'Herren', WOMEN: 'Damen', UNISEX: 'Unisex' }
export const KIND_LABEL: Record<ChartKind, string> = { TOP: 'Oberteil', BOTTOM: 'Hose / Rock' }
export const FIT_LABEL: Record<ProductFit, string> = { SLIM: 'Schmal', REGULAR: 'Normal', OVERSIZED: 'Oversized' }
export const MEASUREMENT_LABEL: Record<MeasurementType, string> = {
  BODY: 'Körpermaße (des Trägers)',
  GARMENT: 'Maße des Kleidungsstücks',
}

export type ChartColumn = 'chest' | 'waist' | 'hips' | 'shoulders' | 'sleeve' | 'inseam'
export const COLUMN_LABEL: Record<ChartColumn, string> = {
  chest: 'Brust', waist: 'Taille', hips: 'Hüfte', shoulders: 'Schulter', sleeve: 'Ärmel', inseam: 'Innenbein',
}

const has = (v: number | null) => v !== null
const rowHas = (r: SizeChartRow, c: ChartColumn): boolean => {
  switch (c) {
    case 'chest': return has(r.chestMin) || has(r.chestMax)
    case 'waist': return has(r.waistMin) || has(r.waistMax)
    case 'hips': return has(r.hipsMin) || has(r.hipsMax)
    case 'shoulders': return has(r.shoulders)
    case 'sleeve': return has(r.sleeve)
    case 'inseam': return has(r.inseam)
  }
}

const COLUMN_ORDER: ChartColumn[] = ['chest', 'waist', 'hips', 'shoulders', 'sleeve', 'inseam']

/** The measurements at least one row has a value for, in reading order. */
export function shownColumns(rows: SizeChartRow[]): ChartColumn[] {
  return COLUMN_ORDER.filter(c => rows.some(r => rowHas(r, c)))
}

const de = (n: number) => String(n).replace('.', ',')

export function formatRange(min: number | null, max: number | null): string {
  if (min === null && max === null) return '–'
  if (min === null || max === null || min === max) return de((min ?? max) as number)
  return `${de(min)}–${de(max)}`
}

/** "52,5" and "52.5" both read as 52.5; empty is null (not given); text that is not a number is NaN. */
export function parseCm(input: string): number | null {
  const t = input.trim().replace(',', '.')
  if (t === '') return null
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN
}

const PAIRS: { label: string; min: keyof SizeChartRow; max: keyof SizeChartRow }[] = [
  { label: 'Brust', min: 'chestMin', max: 'chestMax' },
  { label: 'Taille', min: 'waistMin', max: 'waistMax' },
  { label: 'Hüfte', min: 'hipsMin', max: 'hipsMax' },
]
const SINGLES: { label: string; key: keyof SizeChartRow }[] = [
  { label: 'Schulter', key: 'shoulders' },
  { label: 'Ärmel', key: 'sleeve' },
  { label: 'Innenbein', key: 'inseam' },
]

const outOfRange = (v: number | null) => v !== null && !(v >= MIN_CM && v <= MAX_CM)

/** Every problem the backend would reject, in German, so the brand can fix them before sending. */
export function validateChart(chart: SizeChartRequest): string[] {
  const errors: string[] = []
  if (!chart.name.trim()) errors.push('Bitte gib der Tabelle einen Namen.')
  if (!chart.gender) errors.push('Bitte wähle Damen, Herren oder Unisex.')
  if (!chart.kind) errors.push('Bitte wähle, ob die Tabelle für Oberteile oder Hosen gilt.')

  if (chart.rows.length === 0) errors.push('Mindestens eine Größe ist nötig.')
  if (chart.rows.length > MAX_ROWS) errors.push(`Höchstens ${MAX_ROWS} Größen sind erlaubt.`)

  const seen = new Set<string>()
  chart.rows.forEach((r, i) => {
    const size = r.size.trim()
    const where = size ? `Größe ${size}` : `Zeile ${i + 1}`
    if (!size) errors.push(`${where}: Der Name der Größe fehlt.`)
    else if (size.length > MAX_SIZE_LENGTH) errors.push(`${where}: höchstens ${MAX_SIZE_LENGTH} Zeichen.`)
    else if (seen.has(size.toLowerCase())) errors.push(`${where}: kommt mehrfach vor.`)
    seen.add(size.toLowerCase())

    for (const p of PAIRS) {
      const min = r[p.min] as number | null
      const max = r[p.max] as number | null
      if (outOfRange(min) || outOfRange(max) || Number.isNaN(min) || Number.isNaN(max)) {
        errors.push(`${where}: ${p.label} muss zwischen ${MIN_CM} und ${MAX_CM} cm liegen.`)
      } else if (min !== null && max !== null && min > max) {
        errors.push(`${where}: ${p.label} von ist größer als bis.`)
      }
    }
    for (const s of SINGLES) {
      const v = r[s.key] as number | null
      if (outOfRange(v) || Number.isNaN(v)) errors.push(`${where}: ${s.label} muss zwischen ${MIN_CM} und ${MAX_CM} cm liegen.`)
    }

    if (chart.kind === 'TOP' && !rowHas(r, 'chest')) errors.push(`${where}: Die Brustweite fehlt.`)
    if (chart.kind === 'BOTTOM' && !rowHas(r, 'waist')) errors.push(`${where}: Die Taille fehlt.`)
  })
  return errors
}

/** A draft as an editable chart. What the AI could not tell stays open for the brand to fill in. */
export function draftToChart(draft: SizeChartDraft): SizeChartRequest {
  return {
    name: draft.name ?? '',
    gender: draft.gender,
    kind: draft.kind,
    measurementType: draft.measurementType,
    isDefault: false,
    rows: draft.rows,
  }
}

export const SUGGEST_DELAY_MS = 800
export const SUGGEST_MIN_CHARS = 3

interface SuggesterOptions {
  fetch: (query: string) => Promise<ProductSuggestion[]>
  onResult: (suggestions: ProductSuggestion[]) => void
  /** Called once, when the backend says the day's allowance is used up. */
  onLimit?: () => void
  /** Called when a request failed for any other reason. */
  onError?: () => void
}

/**
 * Type-ahead for the product name. Every call costs money, so it asks only after the brand has
 * stopped typing, only with enough characters, drops answers for text that has since changed, and
 * stops for good once the daily limit is reached.
 */
export function createSuggester({ fetch, onResult, onLimit, onError }: SuggesterOptions) {
  let timer: ReturnType<typeof setTimeout> | null = null
  let latest = 0
  let limited = false

  const clearTimer = () => { if (timer) { clearTimeout(timer); timer = null } }

  return {
    input(text: string) {
      clearTimer()
      const id = ++latest
      const query = text.trim()
      if (query.length < SUGGEST_MIN_CHARS) { onResult([]); return }
      if (limited) return
      timer = setTimeout(() => {
        timer = null
        fetch(query).then(
          result => { if (id === latest) onResult(result) },
          (e: unknown) => {
            if ((e as { code?: string })?.code === 'AI_DAILY_LIMIT') {
              if (!limited) { limited = true; onLimit?.() }
              if (id === latest) onResult([])
              return
            }
            if (id !== latest) return
            onResult([])
            onError?.()
          },
        )
      }, SUGGEST_DELAY_MS)
    },
    cancel() { clearTimer(); latest++ },
  }
}

const BOTTOM_TYPES = new Set(['JEANS', 'CARGO_PANTS', 'JOGGER', 'SHORTS', 'PANTS', 'SKIRT'])

/** The garment kind a product type usually has, as a starting point the brand can change. */
export function garmentKindForType(productType: string): ChartKind {
  return BOTTOM_TYPES.has(productType) ? 'BOTTOM' : 'TOP'
}

/** The brand's charts that fit a product: same kind, and the same gender, a unisex chart, or any for a unisex product. */
export function chartsForProduct(charts: SizeChart[], kind: ChartKind, gender: string): SizeChart[] {
  return charts.filter(c =>
    c.kind === kind && (gender === 'UNISEX' || c.gender === 'UNISEX' || c.gender === gender),
  )
}

/** The chart part of a product update. A missing `sizeChartId` means unchanged, so detaching must say so. */
export function sizeChartUpdate(
  current: number | null | undefined,
  chosen: number | null,
): { sizeChartId?: number; clearSizeChart?: true } {
  if (chosen !== null) return { sizeChartId: chosen }
  return current != null ? { clearSizeChart: true } : {}
}
