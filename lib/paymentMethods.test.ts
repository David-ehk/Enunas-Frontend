import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PAYMENT_METHODS, paymentMethodsText } from './paymentMethods'

describe('payment methods', () => {
  // Terms, FAQ and footers all read this list. The owner confirmed Klarna and American Express on 27 Dec 2026.
  it('names the accepted methods, without bank transfer', () => {
    expect(paymentMethodsText()).toBe('Kreditkarte (Visa, Mastercard, American Express), PayPal, Apple Pay, Google Pay, Klarna und Pay by Bank')
  })

  it('has a logo file for every method shown', () => {
    for (const { file } of PAYMENT_METHODS) {
      expect(existsSync(`public/assets/icons/payment/${file}.svg`), file).toBe(true)
    }
  })
})
