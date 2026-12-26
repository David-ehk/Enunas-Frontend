import { expect, it } from 'vitest'
import { unconfirmedView } from './unconfirmedView'

it('an unconfirmed payment: no word of a transfer, a reservation or a mail, and no second order', () => {
  const { heading, body } = unconfirmedView('processing', { total: 85, cartEmptied: false })
  expect(`${heading} ${body}`).not.toMatch(/überweis|zurückgelegt|E-Mail/i)
  expect(body).toContain('bestelle bitte nicht noch einmal')
})
