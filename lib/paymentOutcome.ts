/**
 * What the confirmation page may claim about an order Mollie just returned the customer from.
 *
 * Mollie redirects back after EVERY outcome — paid, cancelled, failed, expired — and the backend
 * only moves the order out of PENDING once the webhook lands. A cancelled or failed payment is
 * NOT cancelled immediately: the order stays PENDING until the payment provider ends the payment
 * (minutes for a card, about 12 days for a bank transfer). So PENDING can mean "webhook still on its way" or "customer gave up", and the page must
 * not say "Bestellung bestätigt" for it.
 *
 * `paidAt` distinguishes between a never-charged cancelled order (failed) and one that was
 * charged then admin-cancelled (refunded).
 *
 * `awaitingBankTransfer` is true once the backend knows that the customer chose a bank transfer. It
 * can learn that up to half an hour late, so "processing" may still be a transfer.
 */
export type PaymentOutcome = 'confirmed' | 'processing' | 'awaiting-transfer' | 'failed' | 'refunded' | 'unknown'

/** True while a placed order only waits for the customer's bank transfer. */
export function awaitsTransfer(order: { status?: string | null; awaitingBankTransfer?: boolean | null }): boolean {
  return order.status === 'PENDING' && order.awaitingBankTransfer === true
}

export function paymentOutcome(
  status: string | null | undefined,
  paidAt?: string | null,
  awaitingBankTransfer?: boolean | null,
): PaymentOutcome {
  if (!status) return 'unknown'
  if (awaitsTransfer({ status, awaitingBankTransfer })) return 'awaiting-transfer'
  if (status === 'PENDING') return 'processing'
  if (status === 'CANCELLED') {
    if (paidAt) return 'refunded'
    return 'failed'
  }
  return 'confirmed'
}

/**
 * The cart used to be cleared right before the Mollie redirect, so a failed or abandoned payment
 * left the customer with an empty cart. Instead the checkout remembers which order it handed off,
 * and the confirmation page clears the cart only once THAT order is confirmed paid. Matching the
 * order number stops an old confirmation link from wiping a cart built later.
 */
export const PENDING_CHECKOUT_STORAGE_KEY = 'enunas_pending_checkout'

// `storage ?? localStorage` belongs inside each `try`: on the server (and with blocked site data)
// merely reading `localStorage` throws, and as a default parameter that escaped the catch.
type ReadWriteStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export function rememberPendingCheckout(orderNumber: string, storage?: ReadWriteStorage): void {
  try {
    (storage ?? localStorage).setItem(PENDING_CHECKOUT_STORAGE_KEY, orderNumber)
  } catch {
    // Storage unavailable (private mode, blocked site data) — the cart simply stays filled.
  }
}

/** Whether `orderNumber` is the checkout that was handed off, without forgetting it. */
export function isPendingCheckout(orderNumber: string, storage?: ReadWriteStorage): boolean {
  try {
    return (storage ?? localStorage).getItem(PENDING_CHECKOUT_STORAGE_KEY) === orderNumber
  } catch {
    return false
  }
}

/** True — and forgets the hand-off — only when `orderNumber` is the checkout that was handed off. */
export function takePendingCheckout(orderNumber: string, storage?: ReadWriteStorage): boolean {
  try {
    const store = storage ?? localStorage
    if (store.getItem(PENDING_CHECKOUT_STORAGE_KEY) !== orderNumber) return false
    store.removeItem(PENDING_CHECKOUT_STORAGE_KEY)
    return true
  } catch {
    return false
  }
}

/**
 * Apple Pay charges the card before the webhook marks the order paid. While it is still PENDING the
 * confirmation page must not treat it as an abandoned redirect.
 */
const CHARGED_CHECKOUT_STORAGE_KEY = 'enunas_charged_checkout'
const EMPTIED_CART_STORAGE_KEY = 'enunas_charged_cart_emptied'

export function rememberChargedCheckout(orderNumber: string, storage?: ReadWriteStorage): void {
  try {
    (storage ?? localStorage).setItem(CHARGED_CHECKOUT_STORAGE_KEY, orderNumber)
  } catch {
    // Storage unavailable — the page falls back to the redirect wording.
  }
}

export function isChargedCheckout(orderNumber: string, storage?: ReadWriteStorage): boolean {
  try {
    return (storage ?? localStorage).getItem(CHARGED_CHECKOUT_STORAGE_KEY) === orderNumber
  } catch {
    return false
  }
}

/** True the first time only: the caller empties the cart then, and never a newer one. */
export function markCartEmptied(orderNumber: string, storage?: ReadWriteStorage): boolean {
  if (wasCartEmptied(orderNumber, storage)) return false
  try {
    (storage ?? localStorage).setItem(EMPTIED_CART_STORAGE_KEY, orderNumber)
    return true
  } catch {
    return false
  }
}

export function wasCartEmptied(orderNumber: string, storage?: ReadWriteStorage): boolean {
  try {
    return (storage ?? localStorage).getItem(EMPTIED_CART_STORAGE_KEY) === orderNumber
  } catch {
    return false
  }
}
