// The payment methods Enunas names in public: terms, FAQ, footer, cart and checkout all read this
// file. Change a method here and nowhere else.

interface PaymentMethod {
  /** Logo in public/assets/icons/payment (without .svg). */
  file: string
  label: string
  kind: 'card' | 'other'
}

/**
 * NOT CONFIRMED on the live Mollie account, so shown nowhere. Once the owner has seen a method as
 * active in the Mollie dashboard (live mode, not test mode), move its line into PAYMENT_METHODS.
 */
export const UNCONFIRMED_PAYMENT_METHODS: readonly PaymentMethod[] = [
  { file: 'american-express', label: 'American Express', kind: 'card' },
  { file: 'klarna', label: 'Klarna', kind: 'other' },
]

export const PAYMENT_METHODS: readonly PaymentMethod[] = [
  { file: 'visa', label: 'Visa', kind: 'card' },
  { file: 'mastercard', label: 'Mastercard', kind: 'card' },
  { file: 'paypal', label: 'PayPal', kind: 'other' },
  { file: 'apple-pay', label: 'Apple Pay', kind: 'other' },
  { file: 'bank-transfer', label: 'Banküberweisung', kind: 'other' },
]

/** The list as one German phrase: "Kreditkarte (Visa, Mastercard), PayPal … und Banküberweisung". */
export function paymentMethodsText(): string {
  const cards = PAYMENT_METHODS.filter(m => m.kind === 'card').map(m => m.label)
  const others = PAYMENT_METHODS.filter(m => m.kind === 'other').map(m => m.label)
  return new Intl.ListFormat('de-DE', { type: 'conjunction' })
    .format([`Kreditkarte (${cards.join(', ')})`, ...others])
}
