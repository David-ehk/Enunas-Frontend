import { describe, it, expect } from 'vitest'
import type { WithdrawalLookupItem } from '@/lib/api/modules/withdrawalApi'
import { defaultSelection, removeBlocked, reasonText } from './withdrawal'

const item = (itemId: number, withdrawable: boolean): WithdrawalLookupItem => ({
  itemId, productName: 'P', brandId: 1, brandName: 'B', size: null, color: null, quantity: 1,
  status: 'NOT_SHIPPED', deadline: null, withdrawable, reasonNotWithdrawable: null,
  notShippedConfirmed: false, returnStatus: null,
})

describe('defaultSelection', () => {
  it('checks exactly the withdrawable items', () => {
    expect(defaultSelection([item(1, true), item(2, false), item(3, true)])).toEqual([1, 3])
  })
})

describe('removeBlocked', () => {
  it('unchecks the items named in the blocked map and keeps the rest', () => {
    const blocked = new Map([[2, 'ALREADY_WITHDRAWN' as const]])
    expect(removeBlocked([1, 2, 3], blocked)).toEqual([1, 3])
  })
})

describe('reasonText', () => {
  it('names the deadline date for DEADLINE_PASSED', () => {
    expect(reasonText('DEADLINE_PASSED', '2026-12-31')).toBe('Widerrufsfrist abgelaufen am 31.12.2026')
  })
  it('gives the fixed text for a known reason', () => {
    expect(reasonText('CANCELLED', null)).toBe('Storniert')
  })
  it('falls back to a generic text for an unknown reason', () => {
    expect(reasonText('SOMETHING_NEW', null)).toBe('Nicht widerrufbar')
  })
  it('falls back when DEADLINE_PASSED has no deadline', () => {
    expect(reasonText('DEADLINE_PASSED', null)).toBe('Nicht widerrufbar')
  })
})
