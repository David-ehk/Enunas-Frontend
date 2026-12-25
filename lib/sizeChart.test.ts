import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  validateChart, parseCm, draftToChart, shownColumns, formatRange,
  createSuggester, SUGGEST_DELAY_MS, garmentKindForType, chartsForProduct, sizeChartUpdate,
  type SizeChart,
  type SizeChartRequest, type SizeChartRow,
} from './sizeChart'

const row = (size: string, over: Partial<SizeChartRow> = {}): SizeChartRow => ({
  size, position: 0, chestMin: 88, chestMax: 95, waistMin: null, waistMax: null,
  hipsMin: null, hipsMax: null, shoulders: null, sleeve: null, inseam: null, ...over,
})

const chart = (over: Partial<SizeChartRequest> = {}): SizeChartRequest => ({
  name: 'Tops Herren', gender: 'MEN', kind: 'TOP', measurementType: 'BODY', isDefault: false,
  rows: [row('S'), row('M', { chestMin: 96, chestMax: 103 })], ...over,
})

describe('validateChart', () => {
  it('accepts a complete top chart', () => {
    expect(validateChart(chart())).toEqual([])
  })

  it('needs a name, a gender and a kind', () => {
    const errors = validateChart(chart({ name: '  ', gender: null, kind: null }))
    expect(errors).toHaveLength(3)
  })

  it('needs 1 to 15 rows', () => {
    expect(validateChart(chart({ rows: [] }))).not.toEqual([])
    const sixteen = Array.from({ length: 16 }, (_, i) => row(`S${i}`))
    expect(validateChart(chart({ rows: sixteen }))).not.toEqual([])
    const fifteen = Array.from({ length: 15 }, (_, i) => row(`S${i}`))
    expect(validateChart(chart({ rows: fifteen }))).toEqual([])
  })

  it('rejects an empty size, one over 20 characters, and duplicates ignoring case', () => {
    expect(validateChart(chart({ rows: [row('')] }))).not.toEqual([])
    expect(validateChart(chart({ rows: [row('x'.repeat(21))] }))).not.toEqual([])
    expect(validateChart(chart({ rows: [row('m'), row('M')] }))).not.toEqual([])
  })

  it('keeps values between 20 and 250 cm', () => {
    expect(validateChart(chart({ rows: [row('S', { chestMin: 19 })] }))).not.toEqual([])
    expect(validateChart(chart({ rows: [row('S', { chestMax: 251 })] }))).not.toEqual([])
    expect(validateChart(chart({ rows: [row('S', { chestMin: 20, chestMax: 250 })] }))).toEqual([])
  })

  it('rejects a minimum above its maximum', () => {
    expect(validateChart(chart({ rows: [row('S', { chestMin: 100, chestMax: 90 })] }))).not.toEqual([])
  })

  it('needs chest on every row of a top and waist on every row of a bottom', () => {
    const noChest = row('S', { chestMin: null, chestMax: null, waistMin: 70, waistMax: 75 })
    expect(validateChart(chart({ rows: [noChest] }))).not.toEqual([])
    expect(validateChart(chart({ kind: 'BOTTOM', rows: [noChest] }))).toEqual([])
    expect(validateChart(chart({ kind: 'BOTTOM', rows: [row('S')] }))).not.toEqual([])
  })

  it('names the row a problem is in', () => {
    const errors = validateChart(chart({ rows: [row('S'), row('M', { chestMin: 300 })] }))
    expect(errors[0]).toContain('M')
  })
})

describe('parseCm', () => {
  it('reads decimals with a comma or a point', () => {
    expect(parseCm('52,5')).toBe(52.5)
    expect(parseCm(' 52.5 ')).toBe(52.5)
  })
  it('turns empty input into null and garbage into NaN', () => {
    expect(parseCm('')).toBeNull()
    expect(parseCm('   ')).toBeNull()
    expect(parseCm('abc')).toBeNaN()
  })
})

describe('draftToChart', () => {
  it('keeps what the AI found and leaves unknown name, gender and kind open', () => {
    const c = draftToChart({
      name: null, gender: null, kind: null, measurementType: 'GARMENT',
      rows: [row('S')], warnings: ['unleserlich'], confidence: 'low',
    })
    expect(c.name).toBe('')
    expect(c.gender).toBeNull()
    expect(c.kind).toBeNull()
    expect(c.measurementType).toBe('GARMENT')
    expect(c.rows).toHaveLength(1)
    expect(c.isDefault).toBe(false)
  })
})

describe('shownColumns', () => {
  it('lists only the measurements at least one row has', () => {
    const cols = shownColumns([row('S'), row('M', { shoulders: 44 })])
    expect(cols).toEqual(['chest', 'shoulders'])
  })
})

describe('formatRange', () => {
  it('shows a range, a single value, or a dash', () => {
    expect(formatRange(88, 95)).toBe('88–95')
    expect(formatRange(88, 88)).toBe('88')
    expect(formatRange(88, null)).toBe('88')
    expect(formatRange(null, null)).toBe('–')
  })
  it('writes decimals with a comma, as the German page does', () => {
    expect(formatRange(88, 95.5)).toBe('88–95,5')
    expect(formatRange(42.5, 42.5)).toBe('42,5')
  })
})

describe('createSuggester', () => {
  afterEach(() => vi.useRealTimers())

  it('asks once, 800 ms after the last keystroke', async () => {
    vi.useFakeTimers()
    const fetchFn = vi.fn().mockResolvedValue([{ name: 'a', description: 'b' }])
    const onResult = vi.fn()
    const s = createSuggester({ fetch: fetchFn, onResult })
    s.input('Hood')
    vi.advanceTimersByTime(500)
    s.input('Hoodie')
    vi.advanceTimersByTime(SUGGEST_DELAY_MS - 1)
    expect(fetchFn).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(fetchFn).toHaveBeenCalledTimes(1)
    expect(fetchFn.mock.calls[0][0]).toBe('Hoodie')
    expect(onResult).toHaveBeenCalledWith([{ name: 'a', description: 'b' }])
  })

  it('does not ask under 3 characters, and clears the list', async () => {
    vi.useFakeTimers()
    const fetchFn = vi.fn()
    const onResult = vi.fn()
    const s = createSuggester({ fetch: fetchFn, onResult })
    s.input('Ho ')
    await vi.advanceTimersByTimeAsync(SUGGEST_DELAY_MS * 2)
    expect(fetchFn).not.toHaveBeenCalled()
    expect(onResult).toHaveBeenLastCalledWith([])
  })

  it('ignores an answer for text that has changed since', async () => {
    vi.useFakeTimers()
    let resolveFirst: (v: { name: string; description: string }[]) => void = () => {}
    const fetchFn = vi.fn()
      .mockImplementationOnce(() => new Promise(r => { resolveFirst = r }))
      .mockResolvedValueOnce([{ name: 'neu', description: '' }])
    const onResult = vi.fn()
    const s = createSuggester({ fetch: fetchFn, onResult })
    s.input('Hoodie')
    await vi.advanceTimersByTimeAsync(SUGGEST_DELAY_MS)
    s.input('Hoodie schwarz')
    await vi.advanceTimersByTimeAsync(SUGGEST_DELAY_MS)
    resolveFirst([{ name: 'alt', description: '' }])
    await vi.advanceTimersByTimeAsync(0)
    expect(onResult).toHaveBeenCalledTimes(1)
    expect(onResult).toHaveBeenCalledWith([{ name: 'neu', description: '' }])
  })

  it('reports a failed request, so the page can say so', async () => {
    vi.useFakeTimers()
    const onError = vi.fn()
    const s = createSuggester({ fetch: vi.fn().mockRejectedValue(new Error('502')), onResult: vi.fn(), onError })
    s.input('Hoodie')
    await vi.advanceTimersByTimeAsync(SUGGEST_DELAY_MS)
    expect(onError).toHaveBeenCalledTimes(1)
  })

  it('stops asking for the rest of the session once the daily limit is hit', async () => {
    vi.useFakeTimers()
    const limit = Object.assign(new Error('limit'), { status: 429, code: 'AI_DAILY_LIMIT' })
    const fetchFn = vi.fn().mockRejectedValue(limit)
    const onResult = vi.fn()
    const onLimit = vi.fn()
    const s = createSuggester({ fetch: fetchFn, onResult, onLimit })
    s.input('Hoodie')
    await vi.advanceTimersByTimeAsync(SUGGEST_DELAY_MS)
    s.input('Hoodie schwarz')
    await vi.advanceTimersByTimeAsync(SUGGEST_DELAY_MS)
    expect(fetchFn).toHaveBeenCalledTimes(1)
    expect(onLimit).toHaveBeenCalledTimes(1)
  })

  it('cancel() drops a pending call', async () => {
    vi.useFakeTimers()
    const fetchFn = vi.fn()
    const s = createSuggester({ fetch: fetchFn, onResult: vi.fn() })
    s.input('Hoodie')
    s.cancel()
    await vi.advanceTimersByTimeAsync(SUGGEST_DELAY_MS * 2)
    expect(fetchFn).not.toHaveBeenCalled()
  })
})

describe('garmentKindForType', () => {
  it('sizes trousers, skirts and shorts by waist, everything else by chest', () => {
    for (const t of ['JEANS', 'CARGO_PANTS', 'JOGGER', 'SHORTS', 'PANTS', 'SKIRT']) {
      expect(garmentKindForType(t)).toBe('BOTTOM')
    }
    for (const t of ['T_SHIRT', 'HOODIE', 'JACKET', 'DRESS', 'OTHER']) {
      expect(garmentKindForType(t)).toBe('TOP')
    }
  })
})

describe('chartsForProduct', () => {
  const c = (id: number, gender: SizeChart['gender'], kind: SizeChart['kind']): SizeChart =>
    ({ ...chart({ gender, kind }), id, brandId: 1, gender, kind } as SizeChart)
  const all = [c(1, 'MEN', 'TOP'), c(2, 'WOMEN', 'TOP'), c(3, 'UNISEX', 'TOP'), c(4, 'MEN', 'BOTTOM')]

  it('offers charts of the same kind for the same gender, or unisex', () => {
    expect(chartsForProduct(all, 'TOP', 'MEN').map(x => x.id)).toEqual([1, 3])
    expect(chartsForProduct(all, 'BOTTOM', 'WOMEN').map(x => x.id)).toEqual([])
  })
  it('offers every chart of the kind for a unisex product', () => {
    expect(chartsForProduct(all, 'TOP', 'UNISEX').map(x => x.id)).toEqual([1, 2, 3])
  })
})

describe('sizeChartUpdate', () => {
  it('sends the chosen chart', () => {
    expect(sizeChartUpdate(null, 7)).toEqual({ sizeChartId: 7 })
    expect(sizeChartUpdate(3, 7)).toEqual({ sizeChartId: 7 })
  })
  it('detaches with clearSizeChart, since a missing id means unchanged', () => {
    expect(sizeChartUpdate(3, null)).toEqual({ clearSizeChart: true })
  })
  it('sends nothing when no chart was attached and none was chosen', () => {
    expect(sizeChartUpdate(null, null)).toEqual({})
  })
})
