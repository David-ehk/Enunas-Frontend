import { describe, it, expect } from 'vitest'
import { validateResetInput } from './passwordReset'

describe('validateResetInput', () => {
  it('accepts a 6-digit code and a password of 8+ characters that matches the repeat', () => {
    expect(validateResetInput({ code: '123456', password: 'longenough', repeat: 'longenough' })).toBeNull()
  })

  it('trims spaces around the code, as pasted from the email', () => {
    expect(validateResetInput({ code: ' 123456 ', password: 'longenough', repeat: 'longenough' })).toBeNull()
  })

  it('rejects a code that is not exactly 6 digits', () => {
    expect(validateResetInput({ code: '12345', password: 'longenough', repeat: 'longenough' })).toMatch(/6-stellig/)
    expect(validateResetInput({ code: '12345a', password: 'longenough', repeat: 'longenough' })).toMatch(/6-stellig/)
  })

  it('rejects a password under 8 characters', () => {
    expect(validateResetInput({ code: '123456', password: 'short', repeat: 'short' })).toMatch(/8 Zeichen/)
  })

  it('rejects a repeat that differs', () => {
    expect(validateResetInput({ code: '123456', password: 'longenough', repeat: 'longenough!' })).toMatch(/stimmen nicht/)
  })
})
