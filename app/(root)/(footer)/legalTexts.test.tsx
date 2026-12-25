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
