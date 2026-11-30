const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * There is no newsletter endpoint yet, so signing up is a pre-written mail the visitor sends to
 * Enunas. Null when the address isn't valid. encodeURIComponent, not URLSearchParams: mail
 * programs show a "+" for a space literally.
 */
export function newsletterMailto(email: string): string | null {
  const address = email.trim()
  if (!EMAIL_RE.test(address)) return null
  const subject = encodeURIComponent('Newsletter-Anmeldung')
  const body = encodeURIComponent(`Bitte meldet diese Adresse für den Enunas Newsletter an: ${address}`)
  return `mailto:info@enunas.com?subject=${subject}&body=${body}`
}
