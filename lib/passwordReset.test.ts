import { describe, it, expect } from 'vitest'
import { validateResetInput, resetErrorMessage } from './passwordReset'

describe('validateResetInput', () => {
  it('accepts a 6-digit code and a password of 8+ characters that matches the repeat', () => {
    expect(validateResetInput({ email: 'kundin@example.de', code: '123456', password: 'longenough', repeat: 'longenough' })).toBeNull()
  })

  it('trims spaces around the code, as pasted from the email', () => {
    expect(validateResetInput({ email: 'kundin@example.de', code: ' 123456 ', password: 'longenough', repeat: 'longenough' })).toBeNull()
  })

  it('rejects a code that is not exactly 6 digits', () => {
    expect(validateResetInput({ email: 'kundin@example.de', code: '12345', password: 'longenough', repeat: 'longenough' })).toMatch(/6-stellig/)
    expect(validateResetInput({ email: 'kundin@example.de', code: '12345a', password: 'longenough', repeat: 'longenough' })).toMatch(/6-stellig/)
  })

  it('rejects a password under 8 characters', () => {
    expect(validateResetInput({ email: 'kundin@example.de', code: '123456', password: 'short', repeat: 'short' })).toMatch(/8 Zeichen/)
  })

  it('rejects a repeat that differs', () => {
    expect(validateResetInput({ email: 'kundin@example.de', code: '123456', password: 'longenough', repeat: 'longenough!' })).toMatch(/stimmen nicht/)
  })
})

describe('validateResetInput with the account email (ISS-0029)', () => {
  it('asks for the email when step 2 is reached without one', () => {
    expect(validateResetInput({ email: '  ', code: '123456', password: 'longenough', repeat: 'longenough' })).toMatch(/E-Mail/)
  })

  it('rejects an email without an @', () => {
    expect(validateResetInput({ email: 'kundin', code: '123456', password: 'longenough', repeat: 'longenough' })).toMatch(/E-Mail/)
  })

  it('accepts a valid email with the rest', () => {
    expect(validateResetInput({ email: 'kundin@example.de', code: '123456', password: 'longenough', repeat: 'longenough' })).toBeNull()
  })
})

describe('resetErrorMessage', () => {
  it('gives one text for every invalid, expired or burned code', () => {
    expect(resetErrorMessage(400)).toBe('Der Code ist ungültig oder abgelaufen. Fordere einen neuen an.')
  })

  it('says too many attempts on 429', () => {
    expect(resetErrorMessage(429)).toMatch(/Zu viele Versuche/)
  })

  it('falls back to a generic failure for anything else', () => {
    expect(resetErrorMessage(500)).not.toMatch(/Code ist ungültig/)
    expect(resetErrorMessage(undefined)).not.toMatch(/Code ist ungültig/)
  })
})
