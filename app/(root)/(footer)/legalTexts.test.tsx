// Enunas is the seller (owner decision of 24 Dec 2026): what the legal pages say about it must agree.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render } from '@testing-library/react'
import HeroBrand from '@/app/(root)/marken/components/HeroBrand'
import AboutPage from '@/app/(root)/ueber-uns/page'
import AgbsPage from './agbs/page'
import CookieSettingsPage from './cookie-einstellungen/page'
import CookiePolicyPage from './cookie-richtlinien/page'
import PrivacyPage from './datenschutzerklaerung/page'
import FaqsPage from './faqs/page'
import DeliveryPage from './lieferung-&-rücksendung/page'

beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
})

const textOf = (root: Element) => (root.textContent ?? '').replace(/\s+/g, ' ')

function termsSection(id: string) {
  return textOf(render(<AgbsPage />).container.querySelector(`[id="${id}"]`)!)
}

/** One FAQ group is open at a time. */
function faq(group: string) {
  const { container, getByRole } = render(<FaqsPage />)
  fireEvent.click(getByRole('button', { name: new RegExp(group) }))
  return textOf(container)
}

/** The return steps show one at a time: read the page once per step. */
function deliveryPage() {
  const { container, getAllByRole } = render(<DeliveryPage />)
  return getAllByRole('tab').map(step => {
    fireEvent.click(step)
    return textOf(container)
  }).join(' ')
}

describe('who sells', () => {
  it('terms § 1 and FAQ say: you buy from Enunas, the brand only ships', () => {
    expect(termsSection('s1')).toContain('Sie kaufen bei Enunas. Enunas verkauft Ihnen die Artikel im eigenen Namen. Die jeweilige Marke verschickt sie nur.')
    expect(faq('Einkaufen')).toContain('Du kaufst bei Enunas. Die Marke verschickt nur die Ware.')
  })
})

// Bank transfer is not offered at the launch (owner decision of 26 Dec 2026).
describe('paying', () => {
  const pages: [string, () => string][] = [
    ['terms § 2', () => termsSection('s2')],
    ['terms § 3', () => termsSection('s3')],
    ['terms § 4', () => termsSection('s4')],
    ['FAQ', () => faq('Zahlung')],
    ['delivery page', deliveryPage],
  ]
  it.each(pages)('%s does not offer bank transfer', (_, read) => {
    expect(read()).not.toMatch(/überweis/i)
  })

  // The order mail of the backend repeats the last two sentences word for word.
  it('terms name the methods, what happens without a payment, and when the delivery time starts', () => {
    const s3 = termsSection('s3')
    expect(s3).toContain('Kreditkarte (Visa, Mastercard, American Express), PayPal, Apple Pay, Google Pay, Klarna und Pay by Bank')
    expect(s3).toContain('Kommt die Zahlung nicht zustande, weil Sie sie abbrechen oder der Zahlungsanbieter sie ablehnt, endet der Vertrag, ohne dass Ihnen Kosten entstehen.')
    expect(termsSection('s4')).toContain('Die Lieferzeit beginnt am Tag nach dem Zugang der Bestellbestätigung.')
  })
})

describe('faulty goods', () => {
  it('terms § 7, delivery page and FAQ send the customer to Enunas, not to the brand', () => {
    expect(termsSection('s7')).toContain('Schreiben Sie uns an info@enunas.com. An die Marke müssen Sie sich nicht wenden.')
    const customer = 'Schreib uns an info@enunas.com. An die Marke musst du dich nicht wenden.'
    expect(textOf(render(<DeliveryPage />).container)).toContain(customer)
    expect(faq('Rücksendung')).toContain(customer)
  })
})

describe('rights for faulty goods in the terms', () => {
  it('§ 7 names the 12 more months after a repair (§ 475e (5) BGB) and who pays the return', () => {
    const s7 = termsSection('s7')
    expect(s7).toContain('verlängert sich diese Frist einmalig um zwölf Monate')
    expect(s7).toContain('tragen wir die Kosten der Rücksendung')
  })

  it('§ 6 points to § 7 instead of hiding the cost rule', () => {
    const s6 = termsSection('s6')
    expect(s6).toContain('Für mangelhafte Ware gilt § 7.')
    expect(s6).not.toContain('Ist die Ware mangelhaft')
  })
})

// § 355 (1) BGB: a clear statement is enough. Nobody has to approve a withdrawal.
describe('a withdrawal is not an application', () => {
  const pages: [string, () => string][] = [
    ['terms', () => termsSection('s6')],
    ['FAQ', () => faq('Rücksendung')],
    ['delivery page', deliveryPage],
  ]
  it.each(pages)('%s: a return in the account counts as a withdrawal', (_, read) => {
    const text = read()
    expect(text).toContain('gilt als Widerruf')
    expect(text).not.toMatch(/beantrag|Antrag|genehmigt/)
  })

  it('the refund may wait for the goods, which go to the brand and not to us', () => {
    expect(faq('Rücksendung')).not.toContain('bis die Ware bei uns ist')
  })
})

describe('measuring the use of the site', () => {
  it('all three pages admit the test value and none denies any storage', () => {
    for (const Page of [CookieSettingsPage, CookiePolicyPage, PrivacyPage]) {
      const text = textOf(render(<Page />).container)
      expect(text).toMatch(/Testwert .*sofort wieder gelöscht/)
      expect(text).not.toMatch(/ohne Speicher auf|keine Angaben auf (Ihrem|deinem) Gerät/)
    }
  })
})

it('the cookie page says which events are meant', () => {
  expect(textOf(render(<CookieSettingsPage />).container)).toContain('Welche Ereignisse wir dann messen, steht in der Datenschutzerklärung.')
})

describe('what we promise about products', () => {
  it('a brand page does not say that we chose the single pieces', () => {
    const text = textOf(render(<HeroBrand brandName="Acme" />).container)
    expect(text).toContain('Entdecke die Pieces von Acme bei Enunas.')
    expect(text).not.toMatch(/Kuratiert|ausgewählt/)
  })

  it('no guarantee and no check of single products: they go live without our approval', () => {
    expect(faq('Marken')).not.toMatch(/garantier|sorgfältig geprüft/)
    expect(textOf(render(<AboutPage />).container)).not.toContain('Jedes Stück bei Enunas wurde')
  })
})
