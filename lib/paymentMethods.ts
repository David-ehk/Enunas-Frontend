// The payment methods Enunas names in public: terms, FAQ, footer and cart all read this file.
// Change a method here and nowhere else.

interface PaymentMethod {
  /** Logo in public/assets/icons/payment (without .svg). */
  file: string
  label: string
  kind: 'card' | 'other'
}

// The owner's choice, active in Mollie: ask before removing one.
export const PAYMENT_METHODS: readonly PaymentMethod[] = [
  { file: 'visa', label: 'Visa', kind: 'card' },
  { file: 'mastercard', label: 'Mastercard', kind: 'card' },
  { file: 'american-express', label: 'American Express', kind: 'card' },
  { file: 'paypal', label: 'PayPal', kind: 'other' },
  { file: 'apple-pay', label: 'Apple Pay', kind: 'other' },
  { file: 'google-pay', label: 'Google Pay', kind: 'other' },
  { file: 'klarna', label: 'Klarna', kind: 'other' },
  { file: 'pay-by-bank', label: 'Pay by Bank', kind: 'other' },
]

/** The list as one German phrase: "Kreditkarte (Visa, Mastercard, American Express), PayPal, Apple Pay, Google Pay, Klarna und Pay by Bank". */
export function paymentMethodsText(): string {
  const cards = PAYMENT_METHODS.filter(m => m.kind === 'card').map(m => m.label)
  const others = PAYMENT_METHODS.filter(m => m.kind === 'other').map(m => m.label)
  return new Intl.ListFormat('de-DE', { type: 'conjunction' })
    .format([`Kreditkarte (${cards.join(', ')})`, ...others])
}
