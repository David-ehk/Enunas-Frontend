// The withdrawal entry is only offered for orders that were actually paid.
const UNPAID_STATUSES = ['PENDING', 'PAYMENT_FAILED']

export function canWithdrawOrder(status?: string): boolean {
  if (!status) return false
  return !UNPAID_STATUSES.includes(status)
}
