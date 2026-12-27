// The payment methods Enunas names in public: terms, FAQ, footer and cart all read this file.
// Change a method here and nowhere else.

interface PaymentMethod {
  /** Logo in public/assets/icons/payment (without .svg). */
  file: string
  label: string
  kind: 'card' | 'other'
  /** Shown as a logo only: terms and FAQ name it once it is active in the Mollie dashboard (live mode). */
  logoOnly?: true
}

// The logos in the footers are the owner's choice: ask before removing one.
export const PAYMENT_METHODS: readonly PaymentMethod[] = [
  { file: 'visa', label: 'Visa', kind: 'card' },
  { file: 'mastercard', label: 'Mastercard', kind: 'card' },
  { file: 'american-express', label: 'American Express', kind: 'card', logoOnly: true },
  { file: 'paypal', label: 'PayPal', kind: 'other' },
  { file: 'apple-pay', label: 'Apple Pay', kind: 'other' },
  { file: 'klarna', label: 'Klarna', kind: 'other', logoOnly: true },
]

/** The list as one German phrase: "Kreditkarte (Visa, Mastercard), PayPal und Apple Pay". */
export function paymentMethodsText(): string {
  const named = PAYMENT_METHODS.filter(m => !m.logoOnly)
  const cards = named.filter(m => m.kind === 'card').map(m => m.label)
  const others = named.filter(m => m.kind === 'other').map(m => m.label)
  return new Intl.ListFormat('de-DE', { type: 'conjunction' })
    .format([`Kreditkarte (${cards.join(', ')})`, ...others])
}
