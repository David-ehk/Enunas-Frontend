import { FetchError } from '@/lib/api/fetcher'
import type {
  NotWithdrawableReason, WithdrawalLookupItem, WithdrawalReceipt,
} from '@/lib/api/modules/withdrawalApi'
import { withdrawalCopy } from './withdrawalCopy'

// The receipt does not map return numbers to items, so every DELIVERED selection counts as
// returning once any return was opened. Every other selected item is only recorded.
export function receiptGroups(selected: WithdrawalLookupItem[], receipt: WithdrawalReceipt) {
  const hasReturns = receipt.returnNumbers.length > 0
  const returning: WithdrawalLookupItem[] = []
  const recorded: WithdrawalLookupItem[] = []
  for (const it of selected) {
    if (it.status === 'DELIVERED' && hasReturns) returning.push(it)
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
  if (!(err instanceof FetchError)) return errors.generic
  if (err.status === 404) return errors.notFound
  if (err.status === 429) return errors.tooMany
  if (err.status === 409) return blockedReasons(err).size > 0 ? errors.blocked : errors.unpaid
  if (err.status === 400 && err.serverMessage === 'Ein gewählter Artikel gehört nicht zu dieser Bestellung.') {
    return err.serverMessage
  }
  return errors.generic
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

// An item refunded through the admin button comes back as CANCELLED.
export function adminItemStatusText(item: WithdrawalLookupItem): string {
  if (item.reasonNotWithdrawable === 'CANCELLED') return withdrawalCopy.admin.refunded
  return withdrawalCopy.status[item.status]
}
