import { describe, it, expect } from 'vitest'
import { germanErrorMessage, errorRemedies, productDeleteError, returnRequestErrorMessage, brandVerifyErrorMessage, signupErrorMessage, passwordChangeErrorMessage, brandApplyErrorMessage } from './errorCopy'

describe('germanErrorMessage', () => {
  it('translates infra statuses instead of echoing the English backend string', () => {
    expect(germanErrorMessage(401, 'Authentication required')).toMatch(/Sitzung/)
    expect(germanErrorMessage(403, 'Access denied')).toMatch(/Berechtigung/)
    expect(germanErrorMessage(415, 'Content type not supported')).toMatch(/Format/)
    expect(germanErrorMessage(406, 'Not acceptable')).toMatch(/nicht unterstützt/)
    expect(germanErrorMessage(405, 'Method not allowed')).toMatch(/nicht möglich/)
  })

  it('translates the concurrent-edit 409 but keeps a domain 409 verbatim', () => {
    expect(germanErrorMessage(409, 'The record was modified concurrently — please reload and retry'))
      .toMatch(/Seite neu/)
    expect(germanErrorMessage(409, 'Product 41 still has listings. Remove them first.'))
      .toBe('Product 41 still has listings. Remove them first.')
  })

  it('keeps a 400 enum hint verbatim — it names the accepted values', () => {
    const msg = "Invalid value 'NOT_A_STATUS' for 'status'. Allowed values: [PENDING, PAID]"
    expect(germanErrorMessage(400, msg)).toBe(msg)
  })

  it('gives 5xx a single German message', () => {
    expect(germanErrorMessage(500, 'An unexpected error occurred')).toMatch(/Serverfehler/)
    expect(germanErrorMessage(503, null)).toMatch(/Serverfehler/)
  })

  it('prefers a known code over both the status copy and the English message', () => {
    expect(germanErrorMessage(409, 'Product 41 still has listings.', 'PRODUCT_HAS_LISTINGS'))
      .toMatch(/Listings/)
    expect(germanErrorMessage(409, 'Product 41 has been ordered.', 'PRODUCT_HAS_ORDERS'))
      .toMatch(/bereits bestellt/)
    expect(germanErrorMessage(409, 'Referenced elsewhere.', 'PRODUCT_REFERENCED'))
      .toMatch(/Support/)
  })

  it('treats an unknown code as a generic failure rather than echoing the message', () => {
    const msg = 'Product 41 exploded in a novel way'
    expect(germanErrorMessage(409, msg, 'PRODUCT_SOMETHING_NEW')).not.toBe(msg)
    expect(germanErrorMessage(409, msg, 'PRODUCT_SOMETHING_NEW')).toBe('Ein Fehler ist aufgetreten.')
  })

  it('offers only the remedies the code actually allows', () => {
    expect(errorRemedies('PRODUCT_HAS_LISTINGS')).toEqual(['delete-listings', 'archive'])
    // Ordered products can never be deleted, so the listings remedy must not be offered.
    expect(errorRemedies('PRODUCT_HAS_ORDERS')).toEqual(['archive'])
    expect(errorRemedies('PRODUCT_REFERENCED')).toEqual(['support'])
    expect(errorRemedies('PRODUCT_SOMETHING_NEW')).toEqual([])
    expect(errorRemedies(undefined)).toEqual([])
  })

  it('falls back to generic German when the body carried no message', () => {
    expect(germanErrorMessage(418, undefined)).toBe('Ein Fehler ist aufgetreten.')
  })
})

// POST /orders/{id}/return with partial quantities (contract of 7 Oct 2026). The backend message is
// English; the customer sees German copy keyed on the status.
describe('returnRequestErrorMessage', () => {
  it('explains a quantity above what is left (400)', () => {
    expect(returnRequestErrorMessage(400)).toBe('Diese Menge kann nicht mehr zurückgegeben werden. Bitte lade die Seite neu.')
  })

  it('explains why a return is not possible right now (409)', () => {
    expect(returnRequestErrorMessage(409)).toContain('Rückgabefrist')
    expect(returnRequestErrorMessage(409)).toContain('noch bearbeitet')
  })

  it('names the way to withdraw in time although the form refuses (409)', () => {
    expect(returnRequestErrorMessage(409)).toContain('Läuft deine Frist noch? Dann schreib uns an info@enunas.com, welche Artikel du widerrufst. Das genügt.')
  })

  it('falls back to a generic message', () => {
    expect(returnRequestErrorMessage(500)).toBe('Retoure konnte nicht angemeldet werden. Bitte versuche es später erneut. Eilt es? Schreib uns an info@enunas.com, welche Artikel du widerrufst.')
  })
})

describe('brandVerifyErrorMessage', () => {
  it('explains a rejected code in German', () => {
    expect(brandVerifyErrorMessage(400)).toBe('Dieser Code ist nicht richtig. Bitte prüfen Sie die E-Mail und geben Sie ihn noch einmal ein.')
    expect(brandVerifyErrorMessage(409)).toBe('Dieser Code ist abgelaufen oder Ihre E-Mail ist schon bestätigt. Fordern Sie einen neuen Code an oder loggen Sie sich ein.')
    expect(brandVerifyErrorMessage(503)).toBe('Die Bestätigung hat nicht geklappt. Bitte versuchen Sie es später erneut.')
  })
})

describe('account messages are German whatever the backend says', () => {
  it('sign-up', () => {
    expect(signupErrorMessage(400, 'Email already registered')).toBe('Zu dieser E-Mail gibt es schon ein Konto. Bitte melde dich an.')
    expect(signupErrorMessage(400, 'password: Password must be at least 8 characters')).toBe('Bitte prüfe E-Mail und Passwort. Das Passwort braucht mindestens 8 Zeichen.')
    expect(signupErrorMessage(undefined, undefined)).toBe('Die Registrierung hat nicht geklappt. Bitte versuche es später erneut.')
  })
  it('password change', () => {
    expect(passwordChangeErrorMessage(400)).toBe('Das aktuelle Passwort stimmt nicht oder das neue ist nicht erlaubt.')
    expect(passwordChangeErrorMessage(500)).toBe('Das Passwort konnte nicht geändert werden. Bitte versuche es später erneut.')
  })
  it('brand application', () => {
    expect(brandApplyErrorMessage(400, 'Email already registered')).toBe('Zu dieser E-Mail gibt es schon ein Konto. Bitte nehmen Sie eine andere E-Mail oder loggen Sie sich ein.')
    const nameTaken = 'Diesen Markennamen gibt es schon oder er ist nicht möglich. Bitte wählen Sie einen anderen Namen.'
    expect(brandApplyErrorMessage(400, 'Brand name already taken: Acme')).toBe(nameTaken)
    expect(brandApplyErrorMessage(400, 'Brand name produces an invalid or already-taken URL slug. Please choose a different brand name.')).toBe(nameTaken)
    expect(brandApplyErrorMessage(400, 'websiteUrl: must be a valid URL')).toBe('Bitte prüfen Sie Ihre Angaben. Das Passwort braucht mindestens 8 Zeichen.')
  })
})

describe('productDeleteError', () => {
  it.each(['SUSPENDED', 'REJECTED'])('does not send a brand to the archive for a %s product, only Enunas can change its status', status => {
    expect(productDeleteError('PRODUCT_HAS_ORDERS', status)).toEqual({
      message: 'Dieses Produkt wurde bereits bestellt und kann deshalb nicht mehr gelöscht werden. Enunas hat es gesperrt oder abgelehnt, deshalb ist es nicht im Shop.',
      remedies: [],
    })
    expect(productDeleteError('PRODUCT_HAS_LISTINGS', status)).toEqual({
      message: 'Für dieses Produkt gibt es noch Listings. Lösche zuerst die Listings und versuche es erneut.',
      remedies: ['delete-listings'],
    })
  })

  it('keeps the archive as the way out for any other product', () => {
    for (const code of ['PRODUCT_HAS_ORDERS', 'PRODUCT_HAS_LISTINGS']) {
      const error = productDeleteError(code, 'ACTIVE')
      expect(error?.message).toMatch(/[Aa]rchiviere/)
      expect(error?.remedies).toContain('archive')
    }
  })

  it('knows nothing about other codes', () => {
    expect(productDeleteError('PRODUCT_SOMETHING_NEW', 'SUSPENDED')).toBeNull()
    expect(productDeleteError(undefined, 'SUSPENDED')).toBeNull()
  })
})
