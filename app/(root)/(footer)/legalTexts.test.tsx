// Enunas is the seller (owner decision of 24 Dec 2026): what the legal pages say about it must agree.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render } from '@testing-library/react'
import AgbsPage from './agbs/page'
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

describe('who sells', () => {
  it('terms § 1 and FAQ say: you buy from Enunas, the brand only ships', () => {
    expect(termsSection('s1')).toContain('Sie kaufen bei Enunas. Enunas verkauft Ihnen die Artikel im eigenen Namen. Die jeweilige Marke verschickt sie nur.')
    expect(faq('Einkaufen')).toContain('Du kaufst bei Enunas. Die Marke verschickt nur die Ware.')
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
