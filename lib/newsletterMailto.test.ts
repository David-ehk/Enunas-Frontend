import { describe, it, expect } from 'vitest'
import { newsletterMailto } from './newsletterMailto'

describe('newsletterMailto', () => {
  it('writes a sign-up mail to Enunas that carries the entered address', () => {
    const url = new URL(newsletterMailto('  anna+shop@example.com ')!)

    expect(url.protocol).toBe('mailto:')
    expect(url.pathname).toBe('info@enunas.com')
    expect(url.searchParams.get('subject')).toBe('Newsletter-Anmeldung')
    expect(url.searchParams.get('body')).toContain('anna+shop@example.com')
  })

  it.each(['', 'anna', 'anna@example', 'a b@example.com'])('refuses "%s"', value => {
    expect(newsletterMailto(value)).toBeNull()
  })
})
