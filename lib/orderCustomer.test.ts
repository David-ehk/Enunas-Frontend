import { describe, it, expect } from 'vitest'
import { orderCustomerLabel } from './orderCustomer'
import type { AdminCustomer, ApiOrder } from '@/types/api'

const customers = [
  { id: 9, userId: 4, firstName: 'Falsch', lastName: 'Person', email: 'f@example.com' },
  { id: 1, userId: 9, firstName: 'Mia', lastName: 'Muster', email: 'mia@example.com' },
] as unknown as AdminCustomer[]
const order = (o: object) => o as unknown as ApiOrder

describe('orderCustomerLabel', () => {
  it('names the customer whose user placed the order', () => {
    expect(orderCustomerLabel(order({ buyerId: 9, buyerEmail: 'mia@example.com' }), customers)).toBe('Mia Muster')
  })
  it('falls back to the e-mail of the order when the customer is not loaded', () => {
    expect(orderCustomerLabel(order({ buyerId: 77, buyerEmail: 'neu@example.com' }), customers)).toBe('neu@example.com')
  })
})
