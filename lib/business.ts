// Business dashboard (admin), Phase 1 — types and pure logic.
// Orientation view only: not accounting, not GoBD-compliant. The backend's figures are the truth;
// everything computed here (VAT preview) is a typing aid that the response overrides.

import { EURO_INPUT_ERROR, parseEuroInput } from '@/lib/euroInput'

export type EntryType = 'COST' | 'INCOME'
export type VatTreatment = 'GERMAN_VAT' | 'REVERSE_CHARGE' | 'VAT_NOT_DEDUCTIBLE' | 'NO_VAT'

export const COST_CATEGORIES = ['HOSTING', 'SOFTWARE', 'ADS', 'CREATORS', 'EQUIPMENT', 'WRITE_OFF', 'OTHER'] as const
export const INCOME_CATEGORIES = ['BRAND_CONTRIBUTION', 'GRANT', 'ASSET_SALE', 'OTHER'] as const
export const VAT_TREATMENTS: VatTreatment[] = ['GERMAN_VAT', 'REVERSE_CHARGE', 'VAT_NOT_DEDUCTIBLE', 'NO_VAT']

export const CATEGORY_LABELS: Record<string, string> = {
  HOSTING: 'Hosting',
  SOFTWARE: 'Software',
  ADS: 'Werbung',
  CREATORS: 'Creator',
  EQUIPMENT: 'Ausstattung',
  WRITE_OFF: 'Abschreibung Brand-Schuld',
  OTHER: 'Sonstiges',
  BRAND_CONTRIBUTION: 'Brand-Beitrag',
  GRANT: 'Förderung',
  ASSET_SALE: 'Verkauf von Ausstattung',
  MOLLIE_FEES: 'Mollie-Gebühren',
}

export const VAT_LABELS: Record<VatTreatment, { label: string; hint: string }> = {
  GERMAN_VAT: { label: 'Deutsche USt (erstattbar)', hint: 'USt steht auf der Rechnung und ist erstattbar. Bei Einnahmen: USt berechnet und geschuldet. Gezählt: Betrag ohne USt.' },
  REVERSE_CHARGE: { label: 'Reverse Charge', hint: 'Ausländischer Anbieter ohne USt auf der Rechnung. USt nur zur Information. Gezählt: voller Betrag.' },
  VAT_NOT_DEDUCTIBLE: { label: 'USt nicht abziehbar', hint: 'USt berechnet, aber nicht erstattbar. Gezählt: voller Betrag.' },
  NO_VAT: { label: 'Keine USt', hint: 'Privatperson ohne USt. Satz und USt werden als 0 gespeichert.' },
}

export const categoryLabel = (c: string) => CATEGORY_LABELS[c] ?? c

export function categoriesFor(type: EntryType): string[] {
  return type === 'COST' ? [...COST_CATEGORIES] : [...INCOME_CATEGORIES]
}

export function needsChannel(category: string): boolean {
  return category === 'ADS' || category === 'CREATORS'
}

// ─── API shapes ──────────────────────────────────────────────────────────────

export interface EntryRequest {
  type: EntryType
  category: string
  supplier: string
  description: string | null
  note: string | null
  entryDate: string
  countingMonth: string | null
  amount: number
  originalAmount: number | null
  originalCurrency: string | null
  vatTreatment: VatTreatment
  vatRate: number
  vatAmount: number | null
  channel: string | null
  campaign: string | null
  invoiceNumber: string | null
  receiptLocation: string | null
  paidPrivately: boolean
}

export interface BusinessEntry extends Omit<EntryRequest, 'countingMonth' | 'vatAmount'> {
  id: number
  countingMonth: string
  vatAmount: number
  countedAmount: number
  recurringCostId: number | null
  voidedAt: string | null
  voidedBy: string | null
  voidReason: string | null
  createdAt: string
  createdBy: string
  duplicateWarnings: string[]
}

export interface EntryHistoryRow {
  changedAt: string
  adminEmail: string
  action: 'CREATE' | 'EDIT' | 'VOID' | string
  previousValues: string | null
}

export interface RecurringRequest {
  supplier: string
  category: string
  expectedAmount: number
  vatTreatment: VatTreatment
  vatRate: number
  channel: string | null
  campaign: string | null
  description: string | null
  firstMonth: string
  lastMonth: string | null
  active: boolean
}

export interface RecurringCost extends RecurringRequest { id: number }

export interface ConfirmRequest {
  month: string
  amount: number
  entryDate: string | null
  vatAmount: number | null
  invoiceNumber: string | null
  note: string | null
}

export interface ExcludedOrder {
  orderId: number
  orderNumber: string
  reason: string
  excludedBy: string
  excludedAt: string
}

export interface ExpectedItem {
  recurringCostId: number
  supplier: string
  category: string
  month: string
  expectedAmount: number
  vatAmount: number
  countedAmount: number
  channel: string | null
  campaign: string | null
}

export interface BrandMonth {
  brandId: number
  brandName: string
  sales: number
  commission: number
  refunds: number
  returnRate: number | null
  orders: number
}

export interface OverviewMonth {
  month: string
  inProgress: boolean
  canStillChange: boolean
  sales: number
  commission: number
  otherIncome: number
  allCosts: number
  leftOver: number
  marketingSpend: number
  roasOnSales: number | null
  roasOnCommission: number | null
  orders: number
  newCustomers: number
  costPerNewCustomer: number | null
  orderingCustomers: number
  allCostsPerOrderingCustomer: number | null
  platformDiscounts: number
  upsellOrders: number
  upsellCost: number
  excludedSales: number
  mollieFees: number | null
  mollieFeesMissing: boolean
  unconfirmed: number
  expectedItems: ExpectedItem[]
  costsByCategory: { category: string; amount: number }[]
  costsBySupplier: { supplier: string; amount: number }[]
  returnRate: number | null
  moneyPerOrder: number | null
  commissionRate: number | null
  brands: BrandMonth[]
}

export interface BreakEven {
  month: string
  fixedCosts: number
  recurringOtherIncome: number
  commissionNeeded: number
  effectiveCommissionRate: number | null
  salesNeeded: number | null
}

export interface Overview {
  from: string
  to: string
  months: OverviewMonth[]
  breakEven: BreakEven | null
}

export interface Totals {
  start: string | null
  through: string
  leftOver: number
  commission: number
  otherIncome: number
  allCosts: number
  sales: number
  marketingSpend: number
  roasOnSales: number | null
  roasOnCommission: number | null
  newCustomers: number
  costPerNewCustomer: number | null
  orderingCustomers: number
  allCostsPerOrderingCustomer: number | null
  legacyCommissionGross: number
  unrecoveredBrandDebt: number
  monthsWithoutCosts: string[]
  monthsWithMollieFeesMissing: string[]
  openPaymentAlerts: number
}

// ─── Numbers ─────────────────────────────────────────────────────────────────

/** Reads "119,50", "1.234,56" or "119.50", also negative. Null for empty, unreadable or ambiguous input. */
export function parseAmount(input: string): number | null {
  const s = input.trim()
  if (!s.startsWith('-')) return parseEuroInput(s)
  const amount = parseEuroInput(s.slice(1))
  return amount === null ? null : -amount
}

/** What is wrong with a required amount: `missing` when nothing is typed. Undefined when it can be read. */
function amountError(input: string, missing: string): string | undefined {
  if (parseAmount(input) !== null) return undefined
  return input.trim() ? EURO_INPUT_ERROR : missing
}

/** Cents, half away from zero (Java's HALF_UP), without binary-float drift (1.005 → 1.01). */
export function roundHalfUp(n: number): number {
  const sign = n < 0 ? -1 : 1
  return (sign * Math.round(Number((Math.abs(n) * 100).toPrecision(12)))) / 100
}

/** The backend's counting rule, mirrored for the live preview. The response's countedAmount wins. */
export function vatPreview(
  amount: number, treatment: VatTreatment, rate: number, override: number | null,
): { vat: number; counted: number } {
  if (treatment === 'NO_VAT') return { vat: 0, counted: amount }
  if (treatment === 'REVERSE_CHARGE') return { vat: roundHalfUp((amount * rate) / 100), counted: amount }
  const vat = override ?? roundHalfUp(amount - amount / (1 + rate / 100))
  return { vat, counted: treatment === 'GERMAN_VAT' ? roundHalfUp(amount - vat) : amount }
}

export const allowsVatOverride = (t: VatTreatment) => t === 'GERMAN_VAT' || t === 'VAT_NOT_DEDUCTIBLE'

// ─── Entry form ──────────────────────────────────────────────────────────────

export interface EntryForm {
  type: EntryType
  category: string
  supplier: string
  description: string
  note: string
  entryDate: string
  countingMonth: string
  amount: string
  originalAmount: string
  originalCurrency: string
  vatTreatment: VatTreatment
  vatRate: string
  vatAmount: string
  channel: string
  campaign: string
  invoiceNumber: string
  receiptLocation: string
  paidPrivately: boolean
}

export function emptyEntryForm(today: string): EntryForm {
  return {
    type: 'COST', category: 'SOFTWARE', supplier: '', description: '', note: '',
    entryDate: today, countingMonth: '', amount: '', originalAmount: '', originalCurrency: '',
    vatTreatment: 'GERMAN_VAT', vatRate: '19', vatAmount: '', channel: '', campaign: '',
    invoiceNumber: '', receiptLocation: '', paidPrivately: false,
  }
}

export type FormErrors = Partial<Record<string, string>>

function vatRateError(treatment: VatTreatment, rate: string): string | undefined {
  if (treatment === 'NO_VAT') return undefined
  const r = parseAmount(rate)
  if (r === null) return 'USt-Satz angeben.'
  if (r < 0 || r > 100) return 'USt-Satz zwischen 0 und 100.'
  return undefined
}

function channelError(category: string, channel: string): string | undefined {
  if (needsChannel(category) && !channel.trim()) return 'Kanal ist für Werbung und Creator Pflicht.'
  if (!needsChannel(category) && channel.trim()) return 'Kanal nur bei Werbung und Creator.'
  return undefined
}

export function validateEntryForm(f: EntryForm): FormErrors {
  const e: FormErrors = {}
  if (!f.supplier.trim()) e.supplier = f.type === 'INCOME' ? 'Gegenpartei angeben.' : 'Anbieter angeben.'
  if (!f.entryDate) e.entryDate = 'Datum angeben.'
  const amount = parseAmount(f.amount)
  if (amount === null) e.amount = amountError(f.amount, 'Betrag in EUR angeben.')
  else if (f.type === 'INCOME' && amount < 0) e.amount = 'Einnahmen dürfen nicht negativ sein.'

  const orig = f.originalAmount.trim(), cur = f.originalCurrency.trim()
  if (orig && !cur) e.originalCurrency = 'Währung zum Originalbetrag angeben.'
  if (cur && !orig) e.originalAmount = 'Originalbetrag zur Währung angeben.'
  if (orig && parseAmount(orig) === null) e.originalAmount = 'Ungültiger Betrag.'
  if (cur && !/^[A-Za-z]{3}$/.test(cur)) e.originalCurrency = 'Drei Buchstaben, z. B. USD.'

  const rateErr = vatRateError(f.vatTreatment, f.vatRate)
  if (rateErr) e.vatRate = rateErr

  if (f.vatAmount.trim()) {
    const v = parseAmount(f.vatAmount)
    if (!allowsVatOverride(f.vatTreatment)) e.vatAmount = 'USt-Betrag nur bei deutscher oder nicht abziehbarer USt.'
    else if (v === null) e.vatAmount = 'Ungültiger Betrag.'
    else if (amount !== null && v !== 0 && (Math.sign(v) !== Math.sign(amount) || Math.abs(v) > Math.abs(amount)))
      e.vatAmount = 'USt muss 0 sein oder das Vorzeichen des Betrags haben und darf ihn nicht übersteigen.'
  }

  const ch = channelError(f.category, f.channel)
  if (ch) e.channel = ch
  return e
}

const orNull = (s: string) => (s.trim() ? s.trim() : null)

export function toEntryRequest(f: EntryForm): EntryRequest {
  const noVat = f.vatTreatment === 'NO_VAT'
  return {
    type: f.type,
    category: f.category,
    supplier: f.supplier.trim(),
    description: orNull(f.description),
    note: orNull(f.note),
    entryDate: f.entryDate,
    countingMonth: orNull(f.countingMonth),
    amount: parseAmount(f.amount) ?? 0,
    originalAmount: f.originalAmount.trim() ? parseAmount(f.originalAmount) : null,
    originalCurrency: f.originalCurrency.trim() ? f.originalCurrency.trim().toUpperCase() : null,
    vatTreatment: f.vatTreatment,
    vatRate: noVat ? 0 : (parseAmount(f.vatRate) ?? 0),
    vatAmount: allowsVatOverride(f.vatTreatment) && f.vatAmount.trim() ? parseAmount(f.vatAmount) : null,
    channel: needsChannel(f.category) ? orNull(f.channel) : null,
    campaign: orNull(f.campaign),
    invoiceNumber: orNull(f.invoiceNumber),
    receiptLocation: orNull(f.receiptLocation),
    paidPrivately: f.paidPrivately,
  }
}

const str = (v: number | string | null | undefined) => (v === null || v === undefined ? '' : String(v))

/** Form for editing. The VAT is kept as an override only when it differs from the computed one. */
export function entryToForm(e: BusinessEntry): EntryForm {
  const computed = vatPreview(e.amount, e.vatTreatment, e.vatRate, null).vat
  const isOverride = allowsVatOverride(e.vatTreatment) && roundHalfUp(e.vatAmount) !== computed
  return {
    type: e.type, category: e.category, supplier: e.supplier, description: str(e.description), note: str(e.note),
    entryDate: e.entryDate, countingMonth: str(e.countingMonth), amount: str(e.amount),
    originalAmount: str(e.originalAmount), originalCurrency: str(e.originalCurrency),
    vatTreatment: e.vatTreatment, vatRate: str(e.vatRate), vatAmount: isOverride ? str(e.vatAmount) : '',
    channel: str(e.channel), campaign: str(e.campaign), invoiceNumber: str(e.invoiceNumber),
    receiptLocation: str(e.receiptLocation), paidPrivately: e.paidPrivately,
  }
}

// ─── Recurring costs ─────────────────────────────────────────────────────────

export interface RecurringForm {
  supplier: string
  category: string
  expectedAmount: string
  vatTreatment: VatTreatment
  vatRate: string
  channel: string
  campaign: string
  description: string
  firstMonth: string
  lastMonth: string
  active: boolean
}

export function emptyRecurringForm(month: string): RecurringForm {
  return {
    supplier: '', category: 'SOFTWARE', expectedAmount: '', vatTreatment: 'REVERSE_CHARGE', vatRate: '19',
    channel: '', campaign: '', description: '', firstMonth: month, lastMonth: '', active: true,
  }
}

export function recurringToForm(r: RecurringCost): RecurringForm {
  return {
    supplier: r.supplier, category: r.category, expectedAmount: str(r.expectedAmount), vatTreatment: r.vatTreatment,
    vatRate: str(r.vatRate), channel: str(r.channel), campaign: str(r.campaign), description: str(r.description),
    firstMonth: r.firstMonth, lastMonth: str(r.lastMonth), active: r.active,
  }
}

export function validateRecurringForm(f: RecurringForm): FormErrors {
  const e: FormErrors = {}
  if (!f.supplier.trim()) e.supplier = 'Anbieter angeben.'
  const amountErr = amountError(f.expectedAmount, 'Erwarteten Betrag angeben.')
  if (amountErr) e.expectedAmount = amountErr
  if (!f.firstMonth) e.firstMonth = 'Ersten Monat angeben.'
  if (f.lastMonth && f.firstMonth && f.lastMonth < f.firstMonth) e.lastMonth = 'Letzter Monat liegt vor dem ersten.'
  const rateErr = vatRateError(f.vatTreatment, f.vatRate)
  if (rateErr) e.vatRate = rateErr
  const ch = channelError(f.category, f.channel)
  if (ch) e.channel = ch
  return e
}

export function toRecurringRequest(f: RecurringForm): RecurringRequest {
  return {
    supplier: f.supplier.trim(),
    category: f.category,
    expectedAmount: parseAmount(f.expectedAmount) ?? 0,
    vatTreatment: f.vatTreatment,
    vatRate: f.vatTreatment === 'NO_VAT' ? 0 : (parseAmount(f.vatRate) ?? 0),
    channel: needsChannel(f.category) ? orNull(f.channel) : null,
    campaign: orNull(f.campaign),
    description: orNull(f.description),
    firstMonth: f.firstMonth,
    lastMonth: orNull(f.lastMonth),
    active: f.active,
  }
}

/** PATCH replaces only non-null fields: an empty string clears channel, campaign, description. lastMonth can't be cleared. */
export function toRecurringPatch(f: RecurringForm): Partial<Record<keyof RecurringRequest, unknown>> {
  const { lastMonth, ...rest } = toRecurringRequest(f)
  return {
    ...rest,
    channel: needsChannel(f.category) ? f.channel.trim() : '',
    campaign: f.campaign.trim(),
    description: f.description.trim(),
    ...(lastMonth ? { lastMonth } : {}),
  }
}

export function confirmAmountError(amount: string): string | null {
  return amountError(amount, 'Tatsächlichen Betrag angeben (0 ist erlaubt).') ?? null
}

export const REASON_MAX = 500

export function reasonError(reason: string): string | null {
  const r = reason.trim()
  if (!r) return 'Grund angeben.'
  if (r.length > REASON_MAX) return `Höchstens ${REASON_MAX} Zeichen.`
  return null
}

// ─── History ─────────────────────────────────────────────────────────────────

export interface FieldDiff { field: string; before: unknown; after: unknown }

const IGNORED_FIELDS = new Set(['duplicateWarnings'])

function parseSnapshot(s: string | null): Record<string, unknown> | null {
  if (!s) return null
  try { return JSON.parse(s) } catch { return null }
}

/**
 * History is newest first; each row's previousValues is the entry as it was before that change.
 * So the "after" of a row is the snapshot of the row above it, or the current entry for the newest.
 * CREATE has no before: an empty list.
 */
export function historyDiffs(history: EntryHistoryRow[], current: BusinessEntry): FieldDiff[][] {
  return history.map((row, i) => {
    const before = parseSnapshot(row.previousValues)
    if (!before) return []
    const after = i === 0 ? (current as unknown as Record<string, unknown>) : parseSnapshot(history[i - 1].previousValues)
    if (!after) return []
    const fields = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(f => !IGNORED_FIELDS.has(f))
    return fields
      .map(field => ({ field, before: before[field] ?? null, after: after[field] ?? null }))
      .filter(d => JSON.stringify(d.before) !== JSON.stringify(d.after))
  })
}

// ─── Display ─────────────────────────────────────────────────────────────────

const de2 = (n: number) => n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function fmtMoney(n: number | null | undefined): string {
  if (n === null || n === undefined || Number.isNaN(n)) return '–'
  return `${de2(Number(n))} €`
}

/** ROAS and similar ratios. null → "–", never 0. */
export function fmtRatio(n: number | null | undefined): string {
  return n === null || n === undefined || Number.isNaN(n) ? '–' : de2(Number(n))
}

/** A fraction (0.0833) as percent ("8,33 %"). null → "–". */
export function fmtFraction(n: number | null | undefined): string {
  return n === null || n === undefined || Number.isNaN(n) ? '–' : `${de2(Number(n) * 100)} %`
}

export function totalsRange(start: string | null, through: string): string {
  if (!start) return 'Noch keine Daten'
  if (start > through) return `Beginnt ${start}`
  return `${start} – ${through}`
}

export function monthsBetween(from: string, to: string): number {
  const [y1, m1] = from.split('-').map(Number)
  const [y2, m2] = to.split('-').map(Number)
  return (y2 - y1) * 12 + (m2 - m1) + 1
}

export function lastMonths(to: string, n: number): { from: string; to: string } {
  const [y, m] = to.split('-').map(Number)
  const idx = y * 12 + (m - 1) - (n - 1)
  const from = `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`
  return { from, to }
}

/** The current month in Europe/Berlin, as the backend counts months. */
export function berlinMonth(d: Date = new Date()): string {
  return berlinDate(d).slice(0, 7)
}

export function berlinDate(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

const DUPLICATE_COPY: Record<string, string> = {
  'Same invoice number already entered for this supplier': 'Diese Rechnungsnummer ist für diesen Anbieter schon erfasst.',
  'Same supplier, amount and month already entered': 'Gleicher Anbieter, Betrag und Monat ist schon erfasst.',
}

export const duplicateWarningText = (w: string) => DUPLICATE_COPY[w] ?? w
