import { describe, it, expect } from 'vitest'
import { FetchError } from '@/lib/api/fetcher'
import type { WithdrawalLookupItem, WithdrawalReceipt } from '@/lib/api/modules/withdrawalApi'
import { receiptGroups, withdrawalErrorMessage, blockedReasons, formatReceivedAt, formatDeadline, refundErrorText, adminItemStatusText } from './withdrawal'

const item = (itemId: number, status: WithdrawalLookupItem['status']): WithdrawalLookupItem => ({
  itemId, productName: 'P', brandName: 'B', size: null, color: null, quantity: 1,
  status, deadline: null, withdrawable: true, reasonNotWithdrawable: null,
})
const receipt = (over: Partial<WithdrawalReceipt>): WithdrawalReceipt => ({
  declarationId: 1, receivedAt: '2026-12-10T10:00:00Z', orderNumber: 'ENS-1',
  returnNumbers: [], ...over,
})

describe('receiptGroups', () => {
  it('has only the groups returning and recorded', () => {
    const g = receiptGroups([item(1, 'NOT_SHIPPED')], receipt({}))
    expect(Object.keys(g).sort()).toEqual(['recorded', 'returning'])
  })

  it('puts a DELIVERED item in returning when return numbers exist', () => {
    const g = receiptGroups([item(2, 'DELIVERED')], receipt({ returnNumbers: ['RET-1'] }))
    expect(g.returning.map(i => i.itemId)).toEqual([2])
  })

  it('records a SHIPPED item', () => {
    const g = receiptGroups([item(3, 'SHIPPED')], receipt({ returnNumbers: ['RET-1'] }))
    expect(g.recorded.map(i => i.itemId)).toEqual([3])
    expect(g.returning).toEqual([])
  })

  it('records a NOT_SHIPPED item', () => {
    const g = receiptGroups([item(4, 'NOT_SHIPPED')], receipt({}))
    expect(g.recorded.map(i => i.itemId)).toEqual([4])
  })

  it('records a DELIVERED item when no return was opened', () => {
    const g = receiptGroups([item(5, 'DELIVERED')], receipt({ returnNumbers: [] }))
    expect(g.recorded.map(i => i.itemId)).toEqual([5])
    expect(g.returning).toEqual([])
  })

  it('places every selected item in exactly one group', () => {
    const sel = [item(2, 'DELIVERED'), item(3, 'SHIPPED'), item(4, 'NOT_SHIPPED')]
    const g = receiptGroups(sel, receipt({ returnNumbers: ['RET-1'] }))
    const all = [...g.returning, ...g.recorded].map(i => i.itemId).sort()
    expect(all).toEqual([2, 3, 4])
  })
})

describe('withdrawalErrorMessage', () => {
  it('404', () => {
    expect(withdrawalErrorMessage(new FetchError(404, 'x', 'Bestellung nicht gefunden.')))
      .toBe('Wir finden keine Bestellung zu diesen Angaben.')
  })
  it('409 unpaid', () => {
    expect(withdrawalErrorMessage(new FetchError(409, 'x', 'Diese Bestellung ist noch nicht bezahlt.')))
      .toBe('Die Bestellung ist noch nicht bezahlt.')
  })
  it('409 with blocked items', () => {
    const body = { items: [{ itemId: 41, reasonNotWithdrawable: 'DEADLINE_PASSED' }] }
    expect(withdrawalErrorMessage(new FetchError(409, 'x', 'Mindestens ein Artikel kann nicht widerrufen werden.', 'DEADLINE_PASSED', undefined, body)))
      .toBe('Mindestens ein Artikel kann nicht widerrufen werden.')
  })
  it('429', () => {
    expect(withdrawalErrorMessage(new FetchError(429, 'x', 'Too many requests, please try again later.')))
      .toBe('Zu viele Versuche, bitte später erneut.')
  })
  it('400 pass-through of the German server message', () => {
    expect(withdrawalErrorMessage(new FetchError(400, 'x', 'Ein gewählter Artikel gehört nicht zu dieser Bestellung.')))
      .toBe('Ein gewählter Artikel gehört nicht zu dieser Bestellung.')
  })
  it('other errors get the generic message', () => {
    expect(withdrawalErrorMessage(new FetchError(500, 'x', 'boom'))).toBe('Etwas ist schiefgelaufen. Bitte versuche es erneut.')
    expect(withdrawalErrorMessage(new Error('net'))).toBe('Etwas ist schiefgelaufen. Bitte versuche es erneut.')
  })
})

describe('blockedReasons', () => {
  it('maps body.items on a 409', () => {
    const body = { items: [{ itemId: 41, reasonNotWithdrawable: 'DEADLINE_PASSED' }] }
    const m = blockedReasons(new FetchError(409, 'x', 'm', undefined, undefined, body))
    expect(m).toEqual(new Map([[41, 'DEADLINE_PASSED']]))
  })
  it('is empty for non-409 or missing items', () => {
    const body = { items: [{ itemId: 41, reasonNotWithdrawable: 'DEADLINE_PASSED' }] }
    expect(blockedReasons(new FetchError(400, 'x', 'm', undefined, undefined, body)).size).toBe(0)
    expect(blockedReasons(new FetchError(409, 'x', 'm', undefined, undefined, {})).size).toBe(0)
    expect(blockedReasons(new Error('x')).size).toBe(0)
  })
})

describe('date formatting', () => {
  it('shows the receipt instant in Europe/Berlin', () => {
    const s = formatReceivedAt('2026-12-10T23:30:00Z')
    expect(s).toContain('11. Dezember 2026')
    expect(s).toContain('00:30:00')
  })
  it('formats a deadline as a calendar date', () => {
    expect(formatDeadline('2026-12-31')).toBe('31.12.2026')
  })
})

describe('refundErrorText', () => {
  it('asks to reload on 404', () => {
    expect(refundErrorText(new FetchError(404, 'x'))).toBe('Dieser Widerruf existiert nicht mehr. Die Liste wird neu geladen.')
  })
  it('shows the backend message on 409', () => {
    const e = new FetchError(409, 'x', 'Nichts zu erstatten: bereits erstattet')
    expect(refundErrorText(e)).toBe('Nichts zu erstatten: bereits erstattet')
  })
  it('shows the backend message for a definitive Mollie refusal (400, like cancel-items)', () => {
    const e = new FetchError(400, 'Ungültige Anfrage', 'Mollie hat die Erstattung abgelehnt.')
    expect(refundErrorText(e)).toBe('Mollie hat die Erstattung abgelehnt.')
  })
  it('never shows the English backend text for 401, 403 or gateway errors', () => {
    expect(refundErrorText(new FetchError(401, 'Bitte melde dich erneut an.', 'Unauthorized'))).toBe('Bitte melde dich erneut an.')
    expect(refundErrorText(new FetchError(403, 'Keine Berechtigung.', 'Forbidden'))).toBe('Keine Berechtigung.')
    expect(refundErrorText(new FetchError(502, 'Server nicht erreichbar.', 'Bad Gateway'))).toBe('Server nicht erreichbar.')
  })
  it('falls back to the generic text without a backend message or for non-FetchErrors', () => {
    const generic = 'Erstattung fehlgeschlagen. Bitte versuche es erneut.'
    expect(refundErrorText(new FetchError(500, ''))).toBe(generic)
    expect(refundErrorText(new Error('boom'))).toBe(generic)
  })
})

describe('adminItemStatusText', () => {
  it('says erstattet for a CANCELLED item', () => {
    expect(adminItemStatusText({ ...item(1, 'NOT_SHIPPED'), withdrawable: false, reasonNotWithdrawable: 'CANCELLED' })).toBe('erstattet')
  })
  it('uses the shipping status otherwise', () => {
    expect(adminItemStatusText({ ...item(1, 'SHIPPED'), reasonNotWithdrawable: 'ALREADY_WITHDRAWN' })).toBe('unterwegs')
    expect(adminItemStatusText(item(2, 'NOT_SHIPPED'))).toBe('noch nicht versendet, wir erstatten nach Prüfung')
  })
})
