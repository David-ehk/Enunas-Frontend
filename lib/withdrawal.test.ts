import { describe, it, expect } from 'vitest'
import { FetchError } from '@/lib/api/fetcher'
import type { WithdrawalLookupItem, WithdrawalReceipt } from '@/lib/api/modules/withdrawalApi'
import { receiptGroups, withdrawalErrorMessage, blockedReasons, formatReceivedAt, formatDeadline, refundErrorText, adminItemStatusText, refundGroups, refundDueDate } from './withdrawal'

const item = (itemId: number, status: WithdrawalLookupItem['status']): WithdrawalLookupItem => ({
  itemId, productName: 'P', brandId: 1, brandName: 'B', size: null, color: null, quantity: 1,
  status, deadline: null, withdrawable: true, reasonNotWithdrawable: null,
  notShippedConfirmed: false, returnStatus: null,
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

  it('counts only the items the backend names as returning', () => {
    const g = receiptGroups([item(1, 'DELIVERED'), item(2, 'DELIVERED')], receipt({ returnNumbers: ['RET-1'], returnItemIds: [2] }))
    expect(g.returning.map(i => i.itemId)).toEqual([2])
    expect(g.recorded.map(i => i.itemId)).toEqual([1])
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
      .toBe('Die Bestellung ist noch nicht bezahlt. Möchtest du sie trotzdem widerrufen, schreib uns an info@enunas.com. Das genügt.')
  })
  it('409 for any other reason does not claim that the order is unpaid', () => {
    expect(withdrawalErrorMessage(new FetchError(409, 'x', 'Return RET-1 for Acme is already being processed')))
      .toBe('Dein Widerruf konnte hier nicht gespeichert werden. Schreib uns bitte an info@enunas.com, welche Artikel du widerrufst. Das genügt.')
  })
  it('409 with blocked items', () => {
    const body = { items: [{ itemId: 41, reasonNotWithdrawable: 'DEADLINE_PASSED' }] }
    expect(withdrawalErrorMessage(new FetchError(409, 'x', 'Mindestens ein Artikel kann nicht widerrufen werden.', 'DEADLINE_PASSED', undefined, body)))
      .toBe('Mindestens ein Artikel kann nicht widerrufen werden.')
  })
  it('429', () => {
    expect(withdrawalErrorMessage(new FetchError(429, 'x', 'Too many requests, please try again later.')))
      .toBe('Zu viele Versuche, bitte später erneut. Eilt es? Schreib uns an info@enunas.com, welche Artikel du widerrufst.')
  })
  it('400 pass-through of the German server message', () => {
    expect(withdrawalErrorMessage(new FetchError(400, 'x', 'Ein gewählter Artikel gehört nicht zu dieser Bestellung.')))
      .toBe('Ein gewählter Artikel gehört nicht zu dieser Bestellung.')
  })
  it('other errors get the generic message', () => {
    expect(withdrawalErrorMessage(new FetchError(500, 'x', 'boom'))).toBe('Etwas ist schiefgelaufen. Bitte versuche es erneut. Eilt es? Schreib uns an info@enunas.com, welche Artikel du widerrufst.')
    expect(withdrawalErrorMessage(new Error('net'))).toBe('Etwas ist schiefgelaufen. Bitte versuche es erneut. Eilt es? Schreib uns an info@enunas.com, welche Artikel du widerrufst.')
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
  it('says erstattet once the return is REFUNDED', () => {
    expect(adminItemStatusText({ ...item(1, 'DELIVERED'), returnStatus: 'REFUNDED' })).toBe('erstattet')
  })
  it('says the item can be refunded when the brand confirmed it was not shipped', () => {
    expect(adminItemStatusText({ ...item(1, 'NOT_SHIPPED'), notShippedConfirmed: true }))
      .toBe('Nicht versendet: kann erstattet werden')
  })
  it('waits for the brand while there is no answer', () => {
    expect(adminItemStatusText(item(1, 'NOT_SHIPPED'))).toBe('Wartet auf Antwort der Marke')
  })
  it('waits for the return of a SHIPPED or DELIVERED item', () => {
    expect(adminItemStatusText({ ...item(1, 'SHIPPED'), reasonNotWithdrawable: 'ALREADY_WITHDRAWN' }))
      .toBe('Versendet: auf Rücksendung warten')
    expect(adminItemStatusText({ ...item(2, 'DELIVERED'), returnStatus: 'APPROVED' }))
      .toBe('Versendet: auf Rücksendung warten')
  })
  it('points to the returns screen once the return is RECEIVED', () => {
    expect(adminItemStatusText({ ...item(1, 'DELIVERED'), returnStatus: 'RECEIVED' }))
      .toBe('Rücksendung erhalten: unter Rückgaben erstatten')
  })
})

describe('refundGroups', () => {
  const from = (itemId: number, brandId: number, notShippedConfirmed: boolean): WithdrawalLookupItem => ({
    ...item(itemId, 'NOT_SHIPPED'), brandId, brandName: `Marke ${brandId}`, notShippedConfirmed,
  })

  it('separates brands, and answered from unanswered items of one brand', () => {
    const groups = refundGroups([from(1, 10, true), from(2, 20, true), from(3, 10, false), from(4, 10, true)])
    expect(groups.map(({ brandName, itemIds, answered }) => ({ brandName, itemIds, answered }))).toEqual([
      { brandName: 'Marke 10', itemIds: [1, 4], answered: true },
      { brandName: 'Marke 20', itemIds: [2], answered: true },
      { brandName: 'Marke 10', itemIds: [3], answered: false },
    ])
    expect(new Set(groups.map(g => g.key)).size).toBe(3)
  })

  it('leaves out shipped, delivered and cancelled items', () => {
    expect(refundGroups([
      item(1, 'SHIPPED'),
      item(2, 'DELIVERED'),
      { ...item(3, 'NOT_SHIPPED'), reasonNotWithdrawable: 'CANCELLED' },
    ])).toEqual([])
  })

  it('keeps a NOT_SHIPPED item that is blocked for another reason than CANCELLED', () => {
    const groups = refundGroups([{ ...item(1, 'NOT_SHIPPED'), withdrawable: false, reasonNotWithdrawable: 'ALREADY_WITHDRAWN' }])
    expect(groups.map(g => g.itemIds)).toEqual([[1]])
  })
})

describe('refundDueDate', () => {
  it.each([
    ['2026-12-10T10:00:00Z', '24.12.2026'],
    ['2026-12-10T23:30:00Z', '25.12.2026'], // already 11.12. in Berlin
    ['2027-03-20T12:00:00Z', '03.04.2027'], // clocks change in between
  ])('is 14 days after the Berlin day of receipt: %s', (receivedAt, due) => {
    expect(refundDueDate(receivedAt)).toBe(due)
  })
})

describe('an item whose refund is unclear', () => {
  const unclear: WithdrawalLookupItem = { ...item(1, 'NOT_SHIPPED'), withdrawable: false, refundUnclear: true }

  it('is never called erstattet', () => {
    const text = 'Erstattung ungeklärt, bitte in der Bestellung klären'
    expect(adminItemStatusText({ ...unclear, reasonNotWithdrawable: 'CANCELLED' })).toBe(text)
    expect(adminItemStatusText({ ...unclear, status: 'DELIVERED', returnStatus: 'REFUNDED' })).toBe(text)
  })

  it('cannot be refunded a second time from the list', () => {
    expect(refundGroups([{ ...unclear, reasonNotWithdrawable: 'ALREADY_WITHDRAWN' }])).toEqual([])
  })
})
