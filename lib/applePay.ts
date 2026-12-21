import { FetchError } from './api/fetcher'
import { ERROR_CODE_COPY } from './api/errorCopy'
import type { ApiOrder } from '@/types/api'

declare global {
  interface Window {
    ApplePaySession: typeof ApplePaySession
  }
}

const UNAVAILABLE = 'Apple Pay ist gerade nicht verfügbar. Bitte wähle eine andere Zahlungsart.'

/**
 * `unclear`: the card may have been charged, so the customer must not be asked to retry.
 * Without it nothing was charged; `error` is what POST /orders answered.
 */
export type ApplePayFailure =
  | { unclear: true; message: string }
  | { unclear: false; message?: string; error?: unknown }

export interface ApplePayFlow {
  amount: number
  currency: string
  validateMerchant: (validationUrl: string) => Promise<unknown>
  /** Places the order; the card is charged while this runs. */
  pay: (paymentToken: string) => Promise<ApiOrder>
  onSuccess: (order: ApiOrder) => void
  onFailure: (failure: ApplePayFailure) => void
  onCancel: () => void
}

/** Only call after mount: ApplePaySession does not exist on the server. */
export function canUseApplePay(): boolean {
  try {
    return Boolean(window.ApplePaySession?.canMakePayments())
  } catch {
    // Safari throws on an insecure page.
    return false
  }
}

// A definite 4xx means nothing was charged. A lost answer or a 5xx does not.
function toFailure(error: unknown): ApplePayFailure {
  if (error instanceof FetchError && error.status < 500 && error.code !== 'PAYMENT_UNCLEAR') {
    return { unclear: false, error }
  }
  return { unclear: true, message: ERROR_CODE_COPY.PAYMENT_UNCLEAR.message }
}

/** Safari only opens the sheet directly from a click: call this without any await before it. */
export function startApplePay(flow: ApplePayFlow): void {
  try {
    const session = new window.ApplePaySession(3, {
      countryCode: 'DE',
      currencyCode: flow.currency,
      supportedNetworks: ['amex', 'maestro', 'masterCard', 'visa', 'vPay'],
      merchantCapabilities: ['supports3DS'],
      total: { label: 'Enunas', amount: flow.amount.toFixed(2) },
    })
    let authorized = false

    session.onvalidatemerchant = async (event) => {
      try {
        session.completeMerchantValidation(await flow.validateMerchant(event.validationURL))
      } catch {
        try {
          session.abort()
        } catch {
          // Already closed by the customer.
        }
        flow.onFailure({ unclear: false, message: UNAVAILABLE })
      }
    }

    session.onpaymentauthorized = async (event) => {
      authorized = true
      // completePayment throws when the sheet is already gone; the order result still counts.
      const close = (status: number) => {
        try {
          session.completePayment(status)
        } catch {}
      }
      let order: ApiOrder
      try {
        order = await flow.pay(JSON.stringify(event.payment.token))
      } catch (error) {
        close(window.ApplePaySession.STATUS_FAILURE)
        flow.onFailure(toFailure(error))
        return
      }
      close(window.ApplePaySession.STATUS_SUCCESS)
      flow.onSuccess(order)
    }

    // Once authorized an order is being placed: the buttons stay locked until it answers.
    session.oncancel = () => {
      if (!authorized) flow.onCancel()
    }
    session.begin()
  } catch {
    flow.onFailure({ unclear: false, message: UNAVAILABLE })
  }
}
