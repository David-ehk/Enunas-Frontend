import { fetcher, FetchError } from '../fetcher'
import type { SizeChart, SizeChartRequest, SizeChartDraft, ProductSuggestion } from '@/lib/sizeChart'

/**
 * Size charts (BRAND_PARTNER, own charts only) and the two AI helpers that pre-fill forms.
 * Nothing the AI returns is saved: the brand corrects the draft, then posts it as a chart.
 */

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
const UPLOAD_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf']

/** Why a file cannot go to the AI, or null. The backend checks again and answers 400. */
export function uploadError(file: File): string | null {
  if (!UPLOAD_TYPES.includes(file.type)) return 'Bitte lade ein PNG, JPG, WebP oder PDF hoch.'
  if (file.size > MAX_UPLOAD_BYTES) return 'Die Datei ist größer als 10 MB.'
  return null
}

export interface AdminChartPage {
  content: SizeChart[]
  totalElements: number
  totalPages: number
}

export const sizeChartApi = {
  list: () => fetcher<SizeChart[]>('/brandpartner/size-charts'),

  get: (id: number) => fetcher<SizeChart>(`/brandpartner/size-charts/${id}`),

  create: (chart: SizeChartRequest) =>
    fetcher<SizeChart>('/brandpartner/size-charts', { method: 'POST', body: JSON.stringify(chart) }),

  /** Replaces everything. Leaving `isDefault` out counts as false. */
  update: (id: number, chart: SizeChartRequest) =>
    fetcher<SizeChart>(`/brandpartner/size-charts/${id}`, { method: 'PUT', body: JSON.stringify(chart) }),

  remove: (id: number) =>
    fetcher<void>(`/brandpartner/size-charts/${id}`, { method: 'DELETE' }),

  adminList: ({ brandId, page = 0, size = 50 }: { brandId?: number; page?: number; size?: number }) => {
    const qs = new URLSearchParams()
    if (brandId !== undefined) qs.set('brandId', String(brandId))
    qs.set('page', String(page))
    qs.set('size', String(size))
    return fetcher<AdminChartPage>(`/admin/size-charts?${qs}`)
  },

  /** Reads a size guide (image, PDF or pasted text). Send exactly one. Takes up to 60 s; 20 a day. */
  extract: (input: { file: File } | { text: string }) => {
    if ('file' in input) {
      const body = new FormData()
      body.set('file', input.file)
      return fetcher<SizeChartDraft>('/brandpartner/size-charts/extract', { method: 'POST', body })
    }
    return fetcher<SizeChartDraft>('/brandpartner/size-charts/extract', {
      method: 'POST', body: JSON.stringify({ text: input.text }),
    })
  },

  /** Name and description ideas for what the brand has typed so far. Costs money: 200 a day. */
  suggestProducts: async (input: {
    query: string; category?: string; gender?: string; language?: 'de' | 'en'
  }): Promise<ProductSuggestion[]> => {
    const res = await fetcher<{ suggestions: ProductSuggestion[] }>('/brandpartner/product-suggestions', {
      method: 'POST', body: JSON.stringify({ language: 'de', ...input }),
    })
    return res.suggestions ?? []
  },
}

/** German copy for the failures these routes have codes or statuses for; anything else keeps its own message. */
export function sizeChartErrorMessage(e: unknown): string {
  if (!(e instanceof FetchError)) return 'Ein Fehler ist aufgetreten.'
  switch (e.code) {
    case 'SIZE_CHART_IN_USE': {
      const n = e.serverMessage?.match(/\d+/)?.[0]
      return `Diese Größentabelle ist noch bei ${n ? `${n} Produkt(en)` : 'Produkten'} im Einsatz. Wähle dort zuerst eine andere Tabelle.`
    }
    case 'SIZE_CHART_DRAFT_INVALID':
      return `Die KI hat eine Tabelle erkannt, die nicht passt: ${e.serverMessage ?? ''}`.trim()
    case 'AI_DAILY_LIMIT':
      return 'Das Tageslimit für KI-Hilfe ist erreicht. Morgen geht es wieder; du kannst alles auch von Hand eingeben.'
  }
  if (e.status === 502) return 'Die KI ist gerade nicht erreichbar. Bitte gib die Werte von Hand ein oder versuche es später erneut.'
  if (e.status === 504) return 'Die KI hat zu lange gebraucht. Bitte versuche es erneut.'
  return e.message
}
