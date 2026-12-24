import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PAYMENT_METHODS, paymentMethodsText } from './paymentMethods'

describe('payment methods', () => {
  // Terms, FAQ, footer and checkout all read this list. Klarna and American Express stay out until
  // the owner has confirmed them for the live Mollie account.
  it('names the accepted methods, bank transfer included', () => {
    expect(paymentMethodsText()).toBe('Kreditkarte (Visa, Mastercard), PayPal, Apple Pay und Banküberweisung')
  })

  it('has a logo file for every method shown', () => {
    for (const { file } of PAYMENT_METHODS) {
      expect(existsSync(`public/assets/icons/payment/${file}.svg`), file).toBe(true)
    }
  })
})
