import { fetcher, getBaseUrl, FetchError } from '../fetcher'
import { germanErrorMessage } from '../errorCopy'
import type {
  BusinessEntry, ConfirmRequest, EntryHistoryRow, EntryRequest, EntryType, ExcludedOrder, Overview,
  RecurringCost, RecurringRequest, Totals,
} from '@/lib/business'

/** Business dashboard (admin only). All routes under /admin/business. */
const B = '/admin/business'

export interface EntryFilters {
  type?: EntryType | ''
  from?: string
  to?: string
  category?: string
  supplier?: string
  channel?: string
  paidPrivately?: boolean | null
  includeVoided?: boolean
}

export function entriesQuery(f: EntryFilters): string {
  const p = new URLSearchParams()
  for (const key of ['type', 'from', 'to', 'category', 'supplier', 'channel'] as const) {
    const v = f[key]?.trim()
    if (v) p.set(key, v)
  }
  if (f.paidPrivately === true || f.paidPrivately === false) p.set('paidPrivately', String(f.paidPrivately))
  if (f.includeVoided) p.set('includeVoided', 'true')
  const q = p.toString()
  return q ? `?${q}` : ''
}

export interface DownloadedFile { blob: Blob; filename: string }

/** A plain link would not carry the admin token, so downloads go through fetch. */
async function download(path: string, fallbackName: string): Promise<DownloadedFile> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('enunas_token') : null
  const res = await fetch(`${getBaseUrl()}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    let serverMessage: string | undefined
    try { serverMessage = JSON.parse(text).message } catch { serverMessage = text || undefined }
    throw new FetchError(res.status, germanErrorMessage(res.status, serverMessage), serverMessage)
  }
  const disposition = res.headers.get('Content-Disposition') ?? ''
  const filename = /filename="?([^";]+)"?/.exec(disposition)?.[1] ?? fallbackName
  return { blob: await res.blob(), filename }
}

/** Saves a downloaded blob through a temporary object URL. */
export function saveFile({ blob, filename }: DownloadedFile): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const json = (method: string, body?: unknown) => ({ method, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) })

export const businessApi = {
  overview: (from: string, to: string) => fetcher<Overview>(`${B}/overview?from=${from}&to=${to}`),
  totals: () => fetcher<Totals>(`${B}/totals`),

  listEntries: (f: EntryFilters = {}) => fetcher<BusinessEntry[]>(`${B}/entries${entriesQuery(f)}`),
  entriesCsv: (f: EntryFilters = {}) => download(`${B}/entries.csv${entriesQuery(f)}`, 'entries.csv'),
  createEntry: (body: EntryRequest) => fetcher<BusinessEntry>(`${B}/entries`, json('POST', body)),
  /** PATCH replaces every field: always send the whole entry. */
  updateEntry: (id: number, body: EntryRequest) => fetcher<BusinessEntry>(`${B}/entries/${id}`, json('PATCH', body)),
  voidEntry: (id: number, reason: string) => fetcher<BusinessEntry>(`${B}/entries/${id}/void`, json('POST', { reason: reason.trim() })),
  entryHistory: (id: number) => fetcher<EntryHistoryRow[]>(`${B}/entries/${id}/history`),
  suppliers: () => fetcher<string[]>(`${B}/suppliers`),

  listRecurring: () => fetcher<RecurringCost[]>(`${B}/recurring-costs`),
  createRecurring: (body: RecurringRequest) => fetcher<RecurringCost>(`${B}/recurring-costs`, json('POST', body)),
  updateRecurring: (id: number, body: Partial<Record<keyof RecurringRequest, unknown>>) =>
    fetcher<RecurringCost>(`${B}/recurring-costs/${id}`, json('PATCH', body)),
  confirmRecurring: (id: number, body: ConfirmRequest) =>
    fetcher<BusinessEntry>(`${B}/recurring-costs/${id}/confirm`, json('POST', body)),

  listExcluded: () => fetcher<ExcludedOrder[]>(`${B}/excluded-orders`),
  excludeOrder: (orderId: number, reason: string) =>
    fetcher<ExcludedOrder>(`${B}/excluded-orders`, json('POST', { orderId, reason: reason.trim() })),
  unexcludeOrder: (orderId: number) => fetcher<void>(`${B}/excluded-orders/${orderId}`, { method: 'DELETE' }),

  exportMonth: (month: string) => download(`${B}/export?month=${encodeURIComponent(month)}`, `business-${month}.zip`),
}

/** 400 carries the backend's validation message; 409 is a state conflict. */
export function businessErrorMessage(err: unknown, conflict = 'Bereits erledigt — bitte neu laden.'): string {
  if (!(err instanceof FetchError)) return 'Aktion fehlgeschlagen.'
  if (err.status === 409) return err.serverMessage ? `${conflict} (${err.serverMessage})` : conflict
  if (err.status === 400) return err.serverMessage ? `Ungültig: ${err.serverMessage}` : 'Ungültige Eingabe.'
  return err.message
}
