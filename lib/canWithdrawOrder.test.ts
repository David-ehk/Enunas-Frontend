import { describe, it, expect } from 'vitest'
import { canWithdrawOrder } from './canWithdrawOrder'

describe('canWithdrawOrder', () => {
  it.each(['PENDING', 'PAYMENT_FAILED'])('is false for unpaid status %s', (status) => {
    expect(canWithdrawOrder(status)).toBe(false)
  })

  it.each(['PAID', 'SHIPPED', 'PARTIALLY_SHIPPED', 'DELIVERED'])('is true for paid status %s', (status) => {
    expect(canWithdrawOrder(status)).toBe(true)
  })

  it('is false when the status is missing', () => {
    expect(canWithdrawOrder(undefined)).toBe(false)
  })
})
