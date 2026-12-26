import { FetchError } from '@/lib/api/fetcher'
import type {
  NotWithdrawableReason, WithdrawalLookupItem, WithdrawalReceipt,
} from '@/lib/api/modules/withdrawalApi'
import { withdrawalCopy } from './withdrawalCopy'

// The backend names the items whose return was opened in returnItemIds. Without that field every
// DELIVERED selection counts as returning once any return was opened. The rest is only recorded.
export function receiptGroups(selected: WithdrawalLookupItem[], receipt: WithdrawalReceipt) {
  const isReturning = (it: WithdrawalLookupItem) => receipt.returnItemIds
    ? receipt.returnItemIds.includes(it.itemId)
    : it.status === 'DELIVERED' && receipt.returnNumbers.length > 0
  const returning: WithdrawalLookupItem[] = []
  const recorded: WithdrawalLookupItem[] = []
  for (const it of selected) {
    if (isReturning(it)) returning.push(it)
    else recorded.push(it)
  }
  return { returning, recorded }
}

export function blockedReasons(err: unknown): Map<number, NotWithdrawableReason> {
  const map = new Map<number, NotWithdrawableReason>()
  if (!(err instanceof FetchError) || err.status !== 409) return map
  const items = (err.body as { items?: unknown } | undefined)?.items
  if (!Array.isArray(items)) return map
  for (const i of items) {
    if (i && typeof i.itemId === 'number' && typeof i.reasonNotWithdrawable === 'string') {
      map.set(i.itemId, i.reasonNotWithdrawable as NotWithdrawableReason)
    }
  }
  return map
}

export function withdrawalErrorMessage(err: unknown): string {
  const { errors } = withdrawalCopy
  const generic = `${errors.generic} ${errors.urgent}`
  if (!(err instanceof FetchError)) return generic
  if (err.status === 404) return errors.notFound
  if (err.status === 429) return `${errors.tooMany} ${errors.urgent}`
  if (err.status === 409) {
    if (blockedReasons(err).size > 0) return errors.blocked
    return err.serverMessage === 'Diese Bestellung ist noch nicht bezahlt.' ? errors.unpaid : errors.notStored
  }
  if (err.status === 400 && err.serverMessage === 'Ein gewählter Artikel gehört nicht zu dieser Bestellung.') {
    return err.serverMessage
  }
  return generic
}

// Any ISO instant, shown in Berlin time (the legal receipt time).
export function formatReceivedAt(iso: string): string {
  return new Intl.DateTimeFormat('de-DE', {
    timeZone: 'Europe/Berlin', dateStyle: 'long', timeStyle: 'medium',
  }).format(new Date(iso))
}

// 'YYYY-MM-DD' is a calendar day: reorder the parts, no Date (no time zone shift).
export function formatDeadline(date: string): string {
  const [y, m, d] = date.split('-')
  return `${d}.${m}.${y}`
}

// Refund deadline of § 357 BGB: 14 days after the withdrawal arrived, counted in Berlin calendar days.
export function refundDueDate(receivedAt: string): string {
  const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date(receivedAt)) // YYYY-MM-DD
  const due = new Date(`${day}T00:00:00Z`)
  due.setUTCDate(due.getUTCDate() + 14)
  return formatDeadline(due.toISOString().slice(0, 10))
}

export function defaultSelection(items: WithdrawalLookupItem[]): number[] {
  return items.filter(i => i.withdrawable).map(i => i.itemId)
}

export function removeBlocked(selected: number[], blocked: Map<number, NotWithdrawableReason>): number[] {
  return selected.filter(id => !blocked.has(id))
}

// The backend may add reasons later: anything unknown gets the generic text.
export function reasonText(reason: string | null, deadline: string | null): string {
  const { reason: texts } = withdrawalCopy
  if (reason === 'DEADLINE_PASSED') {
    return deadline ? texts.DEADLINE_PASSED.replace('{date}', formatDeadline(deadline)) : texts.unknown
  }
  if (reason === 'CANCELLED' || reason === 'ALREADY_WITHDRAWN' || reason === 'ALREADY_RETURNED') return texts[reason]
  return texts.unknown
}

// Admin refund errors. Like cancel-items, only 400 (Mollie refused) and 409 ("Nichts zu erstatten: …")
// carry German backend copy; every other status uses the fetcher's German message.
export function refundErrorText(err: unknown): string {
  const { admin } = withdrawalCopy
  if (!(err instanceof FetchError)) return admin.refundFailed
  if (err.status === 404) return admin.notFound
  if ((err.status === 400 || err.status === 409) && err.serverMessage) return err.serverMessage
  return err.message || admin.refundFailed
}

// An item refunded through the admin button comes back as CANCELLED, a refunded return as REFUNDED.
export function adminItemStatusText(item: WithdrawalLookupItem): string {
  const { admin } = withdrawalCopy
  if (item.refundUnclear) return admin.refundUnclear
  if (item.reasonNotWithdrawable === 'CANCELLED' || item.returnStatus === 'REFUNDED') return admin.refunded
  if (item.returnStatus === 'RECEIVED') return admin.returnReceived
  if (item.status !== 'NOT_SHIPPED') return admin.awaitingReturn
  return item.notShippedConfirmed ? admin.notShippedConfirmed : admin.awaitingBrand
}

export interface RefundGroup { key: string; brandName: string; itemIds: number[]; answered: boolean }

// One refund button per brand and answer: only items not shipped and not yet cancelled are open.
// An unclear refund gets no button: it may have gone out.
export function refundGroups(items: WithdrawalLookupItem[]): RefundGroup[] {
  const groups = new Map<string, RefundGroup>()
  for (const it of items) {
    if (it.status !== 'NOT_SHIPPED' || it.reasonNotWithdrawable === 'CANCELLED' || it.refundUnclear) continue
    const answered = it.notShippedConfirmed
    const key = `${it.brandId}-${answered}`
    const group = groups.get(key) ?? { key, brandName: it.brandName, itemIds: [], answered }
    group.itemIds.push(it.itemId)
    groups.set(key, group)
  }
  return [...groups.values()]
}
