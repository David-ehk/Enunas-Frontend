import { describe, expect, it } from 'vitest'
import { CUSTOMER_RETURN_STAGE_LABELS, customerReturnText } from './returnsApi'

describe('what the customer reads about a return', () => {
  it('asks for the goods within 14 days, the same before and after the admin step', () => {
    const text = 'Deine Retoure ist angemeldet. Bitte sende die Ware innerhalb von 14 Tagen ab der Anmeldung an die Adresse unten zurück.'
    expect(customerReturnText({ status: 'REQUESTED', reason: 'WRONG_SIZE' })).toBe(text)
    expect(customerReturnText({ status: 'APPROVED', reason: 'WRONG_SIZE' })).toBe(text)
  })

  it('names a check only for a fault, and only for the postage', () => {
    expect(customerReturnText({ status: 'REQUESTED', reason: 'DEFECTIVE' })).toContain('Den Mangel prüfen wir nur wegen deiner Rücksendekosten.')
    expect(customerReturnText({ status: 'REQUESTED', reason: 'OTHER' })).not.toContain('prüfen')
  })

  it('goes on after the goods arrived', () => {
    expect(customerReturnText({ status: 'RECEIVED' })).toBe('Deine Rücksendung ist eingegangen. Die Erstattung wird vorbereitet.')
    expect(customerReturnText({ status: 'REFUNDED' })).toBeNull()
  })

  it('no stage sounds like an application', () => {
    expect(Object.values(CUSTOMER_RETURN_STAGE_LABELS).join(' ')).not.toMatch(/beantragt|genehmigt/i)
  })
})
