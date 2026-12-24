// The payment methods Enunas names in public: terms, FAQ, footer, cart and checkout all read this
// file. Change a method here and nowhere else.

/** 'mollie': no method is sent with the order, the customer picks one on Mollie's page. */
export type PaymentChoiceId = 'mollie' | 'paypal' | 'apple-pay'

interface PaymentMethod {
  /** Logo in public/assets/icons/payment (without .svg). */
  file: string
  label: string
  kind: 'card' | 'other'
  /** The option in the checkout that leads to this method. */
  choice: PaymentChoiceId
}

// Add a method once the owner has seen it as active in the Mollie dashboard (live mode). American
// Express and Klarna are not confirmed there.
export const PAYMENT_METHODS: readonly PaymentMethod[] = [
  { file: 'visa', label: 'Visa', kind: 'card', choice: 'mollie' },
  { file: 'mastercard', label: 'Mastercard', kind: 'card', choice: 'mollie' },
  { file: 'paypal', label: 'PayPal', kind: 'other', choice: 'paypal' },
  { file: 'apple-pay', label: 'Apple Pay', kind: 'other', choice: 'apple-pay' },
  { file: 'bank-transfer', label: 'Banküberweisung', kind: 'other', choice: 'mollie' },
]

/** The list as one German phrase: "Kreditkarte (Visa, Mastercard), PayPal … und Banküberweisung". */
export function paymentMethodsText(): string {
  const cards = PAYMENT_METHODS.filter(m => m.kind === 'card').map(m => m.label)
  const others = PAYMENT_METHODS.filter(m => m.kind === 'other').map(m => m.label)
  return new Intl.ListFormat('de-DE', { type: 'conjunction' })
    .format([`Kreditkarte (${cards.join(', ')})`, ...others])
}
