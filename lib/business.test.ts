import { EURO_INPUT_ERROR } from './euroInput'
import { describe, it, expect } from 'vitest'
import {
  categoriesFor, needsChannel, roundHalfUp, vatPreview, parseAmount,
  emptyEntryForm, validateEntryForm, toEntryRequest, entryToForm,
  emptyRecurringForm, validateRecurringForm, toRecurringRequest, toRecurringPatch,
  confirmAmountError, historyDiffs, totalsRange, fmtRatio, fmtFraction, monthsBetween,
  lastMonths, reasonError,
} from './business'
import type { BusinessEntry, EntryForm, RecurringCost, RecurringForm } from './business'

const form = (over: Partial<EntryForm> = {}): EntryForm => ({
  ...emptyEntryForm('2026-12-01'),
  supplier: 'Shopify', amount: '119', vatTreatment: 'GERMAN_VAT', vatRate: '19', ...over,
})

describe('categories and channel rule', () => {
  it('offers cost and income categories by type', () => {
    expect(categoriesFor('COST')).toEqual(['HOSTING', 'SOFTWARE', 'ADS', 'CREATORS', 'EQUIPMENT', 'WRITE_OFF', 'OTHER'])
    expect(categoriesFor('INCOME')).toEqual(['BRAND_CONTRIBUTION', 'GRANT', 'ASSET_SALE', 'OTHER'])
  })

  it('needs a channel only for ADS and CREATORS', () => {
    expect(needsChannel('ADS')).toBe(true)
    expect(needsChannel('CREATORS')).toBe(true)
    expect(needsChannel('SOFTWARE')).toBe(false)
  })
})

describe('parseAmount', () => {
  it('reads German and English decimal input', () => {
    expect(parseAmount('119,50')).toBe(119.5)
    expect(parseAmount('1.234,56')).toBe(1234.56)
    expect(parseAmount('119.50')).toBe(119.5)
    expect(parseAmount('-20')).toBe(-20)
  })

  it('reads a lone thousands dot as thousands and refuses an ambiguous comma', () => {
    expect(parseAmount('1.299')).toBe(1299)
    expect(parseAmount('-1.299')).toBe(-1299)
    expect(parseAmount('1,299')).toBeNull()
  })

  it('returns null for empty or invalid input', () => {
    expect(parseAmount('')).toBeNull()
    expect(parseAmount('abc')).toBeNull()
  })
})

describe('roundHalfUp', () => {
  it('rounds half away from zero to cents', () => {
    expect(roundHalfUp(1.005)).toBe(1.01)
    expect(roundHalfUp(2.675)).toBe(2.68)
    expect(roundHalfUp(-1.005)).toBe(-1.01)
  })
})

describe('vatPreview', () => {
  it('GERMAN_VAT counts the amount without VAT', () => {
    expect(vatPreview(119, 'GERMAN_VAT', 19, null)).toEqual({ vat: 19, counted: 100 })
  })

  it('REVERSE_CHARGE adds VAT on top for information and counts the amount', () => {
    expect(vatPreview(500, 'REVERSE_CHARGE', 19, null)).toEqual({ vat: 95, counted: 500 })
  })

  it('VAT_NOT_DEDUCTIBLE shows the VAT inside but counts the amount', () => {
    expect(vatPreview(119, 'VAT_NOT_DEDUCTIBLE', 19, null)).toEqual({ vat: 19, counted: 119 })
  })

  it('NO_VAT has no VAT', () => {
    expect(vatPreview(50, 'NO_VAT', 19, null)).toEqual({ vat: 0, counted: 50 })
  })

  it('uses the VAT override for a mixed-rate receipt', () => {
    expect(vatPreview(110, 'GERMAN_VAT', 19, 12.5)).toEqual({ vat: 12.5, counted: 97.5 })
  })

  it('rounds the VAT to cents half-up', () => {
    // 10 - 10/1.19 = 1.59663… → 1.60
    expect(vatPreview(10, 'GERMAN_VAT', 19, null)).toEqual({ vat: 1.6, counted: 8.4 })
  })
})

describe('validateEntryForm', () => {
  it('accepts a complete cost', () => {
    expect(validateEntryForm(form())).toEqual({})
  })

  it('requires supplier, entry date, amount and a VAT rate', () => {
    const e = validateEntryForm(form({ supplier: ' ', entryDate: '', amount: '', vatRate: '' }))
    expect(Object.keys(e).sort()).toEqual(['amount', 'entryDate', 'supplier', 'vatRate'])
  })

  it('does not need a VAT rate for NO_VAT', () => {
    expect(validateEntryForm(form({ vatTreatment: 'NO_VAT', vatRate: '' }))).toEqual({})
  })

  it('keeps the VAT rate between 0 and 100', () => {
    expect(validateEntryForm(form({ vatRate: '101' })).vatRate).toBeDefined()
    expect(validateEntryForm(form({ vatRate: '-1' })).vatRate).toBeDefined()
  })

  it('allows a negative cost but not negative income', () => {
    expect(validateEntryForm(form({ amount: '-20' }))).toEqual({})
    expect(validateEntryForm(form({ type: 'INCOME', category: 'GRANT', amount: '-20' })).amount).toBeDefined()
  })

  it('requires a channel for ADS and forbids one elsewhere', () => {
    expect(validateEntryForm(form({ category: 'ADS', channel: '' })).channel).toBeDefined()
    expect(validateEntryForm(form({ category: 'ADS', channel: 'meta' }))).toEqual({})
    expect(validateEntryForm(form({ category: 'SOFTWARE', channel: 'meta' })).channel).toBeDefined()
  })

  it('needs original amount and currency together, currency as 3 letters', () => {
    expect(validateEntryForm(form({ originalAmount: '100' })).originalCurrency).toBeDefined()
    expect(validateEntryForm(form({ originalCurrency: 'USD' })).originalAmount).toBeDefined()
    expect(validateEntryForm(form({ originalAmount: '100', originalCurrency: 'US' })).originalCurrency).toBeDefined()
    expect(validateEntryForm(form({ originalAmount: '100', originalCurrency: 'usd' }))).toEqual({})
  })

  it('allows the VAT override only for GERMAN_VAT and VAT_NOT_DEDUCTIBLE', () => {
    expect(validateEntryForm(form({ vatAmount: '10' }))).toEqual({})
    expect(validateEntryForm(form({ vatTreatment: 'VAT_NOT_DEDUCTIBLE', vatAmount: '10' }))).toEqual({})
    expect(validateEntryForm(form({ vatTreatment: 'REVERSE_CHARGE', vatAmount: '10' })).vatAmount).toBeDefined()
  })

  it('keeps the VAT override zero or with the sign of the amount, and not above it', () => {
    expect(validateEntryForm(form({ vatAmount: '0' }))).toEqual({})
    expect(validateEntryForm(form({ vatAmount: '-5' })).vatAmount).toBeDefined()
    expect(validateEntryForm(form({ vatAmount: '120' })).vatAmount).toBeDefined()
    expect(validateEntryForm(form({ amount: '-20', vatAmount: '-3' }))).toEqual({})
  })
})

describe('toEntryRequest', () => {
  it('builds the full request body with numbers and nulls', () => {
    expect(toEntryRequest(form({ description: 'Basic plan', invoiceNumber: 'INV-1001' }))).toEqual({
      type: 'COST', category: 'SOFTWARE', supplier: 'Shopify', description: 'Basic plan', note: null,
      entryDate: '2026-12-01', countingMonth: null, amount: 119, originalAmount: null, originalCurrency: null,
      vatTreatment: 'GERMAN_VAT', vatRate: 19, vatAmount: null, channel: null, campaign: null,
      invoiceNumber: 'INV-1001', receiptLocation: null, paidPrivately: false,
    })
  })

  it('stores NO_VAT with rate 0 and upper-cases the currency', () => {
    const r = toEntryRequest(form({ vatTreatment: 'NO_VAT', vatRate: '', originalAmount: '100', originalCurrency: 'usd' }))
    expect(r.vatRate).toBe(0)
    expect(r.originalCurrency).toBe('USD')
  })

  it('trims the channel', () => {
    expect(toEntryRequest(form({ category: 'ADS', channel: '  meta ' })).channel).toBe('meta')
  })
})

describe('entryToForm', () => {
  it('round-trips an entry into the request for a full PATCH', () => {
    const entry = {
      id: 7, type: 'COST', category: 'SOFTWARE', supplier: 'Shopify', description: 'Basic plan', note: null,
      entryDate: '2026-12-01', countingMonth: '2026-12', amount: 119, originalAmount: null, originalCurrency: null,
      vatTreatment: 'GERMAN_VAT', vatRate: 19, vatAmount: 19, countedAmount: 100, channel: null, campaign: null,
      invoiceNumber: 'INV-1001', receiptLocation: null, paidPrivately: false, recurringCostId: null,
      voidedAt: null, voidedBy: null, voidReason: null, createdAt: '2026-12-02T09:15:00', createdBy: 'a', duplicateWarnings: [],
    } as BusinessEntry
    const r = toEntryRequest(entryToForm(entry))
    expect(r.countingMonth).toBe('2026-12')
    expect(r.amount).toBe(119)
    // The stored VAT is computed, not an override: editing must not freeze it.
    expect(r.vatAmount).toBeNull()
  })
})

describe('recurring costs', () => {
  const rform: RecurringForm = { ...emptyRecurringForm('2026-12'), supplier: 'Vercel', category: 'SOFTWARE', expectedAmount: '20', vatTreatment: 'REVERSE_CHARGE', vatRate: '19' }

  it('accepts a valid form and rejects lastMonth before firstMonth', () => {
    expect(validateRecurringForm(rform)).toEqual({})
    expect(validateRecurringForm({ ...rform, lastMonth: '2026-11' }).lastMonth).toBeDefined()
  })

  it('applies the channel rule', () => {
    expect(validateRecurringForm({ ...rform, category: 'ADS' }).channel).toBeDefined()
  })

  it('creates with nulls for empty optional fields', () => {
    expect(toRecurringRequest(rform)).toEqual({
      supplier: 'Vercel', category: 'SOFTWARE', expectedAmount: 20, vatTreatment: 'REVERSE_CHARGE', vatRate: 19,
      channel: null, campaign: null, description: null, firstMonth: '2026-12', lastMonth: null, active: true,
    })
  })

  it('patches with empty strings to clear channel, campaign and description, and leaves lastMonth out when unset', () => {
    const p = toRecurringPatch(rform)
    expect(p.channel).toBe('')
    expect(p.campaign).toBe('')
    expect(p.description).toBe('')
    expect('lastMonth' in p).toBe(false)
  })

  it('confirm accepts 0 but not an empty amount', () => {
    expect(confirmAmountError('0')).toBeNull()
    expect(confirmAmountError('')).toBe('Tatsächlichen Betrag angeben (0 ist erlaubt).')
  })
})

describe('reasonError', () => {
  it('requires a reason of at most 500 characters', () => {
    expect(reasonError(' ')).not.toBeNull()
    expect(reasonError('a'.repeat(500))).toBeNull()
    expect(reasonError('a'.repeat(501))).not.toBeNull()
  })
})

describe('historyDiffs', () => {
  const current = { id: 7, amount: 120, supplier: 'Shopify', voidReason: 'Doppelt' } as unknown as BusinessEntry
  const history = [
    { changedAt: '2026-12-02T10:00:00', adminEmail: 'a', action: 'VOID', previousValues: JSON.stringify({ id: 7, amount: 120, supplier: 'Shopify', voidReason: null }) },
    { changedAt: '2026-12-02T09:30:00', adminEmail: 'a', action: 'EDIT', previousValues: JSON.stringify({ id: 7, amount: 119, supplier: 'Shopify', voidReason: null }) },
    { changedAt: '2026-12-02T09:15:00', adminEmail: 'a', action: 'CREATE', previousValues: null },
  ]

  it('compares each change with the state after it', () => {
    const d = historyDiffs(history, current)
    expect(d[0]).toEqual([{ field: 'voidReason', before: null, after: 'Doppelt' }])
    expect(d[1]).toEqual([{ field: 'amount', before: 119, after: 120 }])
    expect(d[2]).toEqual([])
  })
})

describe('display helpers', () => {
  it('shows "–" for a null ratio, never 0', () => {
    expect(fmtRatio(null)).toBe('–')
    expect(fmtRatio(11.9)).toBe('11,90')
    expect(fmtFraction(null)).toBe('–')
    expect(fmtFraction(0.0833)).toBe('8,33 %')
  })

  it('describes the totals range, including a start in the future', () => {
    expect(totalsRange(null, '2026-12')).toBe('Noch keine Daten')
    expect(totalsRange('2027-02', '2026-12')).toBe('Beginnt 2027-02')
    expect(totalsRange('2026-09', '2026-12')).toBe('2026-09 – 2026-12')
  })

  it('counts months inclusively and builds a range ending at a month', () => {
    expect(monthsBetween('2026-11', '2026-12')).toBe(2)
    expect(monthsBetween('2025-01', '2026-12')).toBe(24)
    expect(lastMonths('2026-02', 3)).toEqual({ from: '2025-12', to: '2026-02' })
  })
})

it('says how to write an amount that can be read in two ways, instead of asking for one', () => {
  expect(validateEntryForm({ ...emptyEntryForm('2026-12-24'), amount: '1,299' }).amount).toBe(EURO_INPUT_ERROR)
  expect(validateRecurringForm({ ...emptyRecurringForm('2026-12'), expectedAmount: '1,299' }).expectedAmount).toBe(EURO_INPUT_ERROR)
  expect(confirmAmountError('1,299')).toBe(EURO_INPUT_ERROR)
})
