// The backend now returns a guaranteed, non-null `message` on every error path — but always in
// English ("Authentication required", "Access denied", …). The UI is German, so infra-layer
// statuses get our own copy keyed on the status code. Domain-specific messages (a 400 that lists
// the accepted enum values, a 409 that names the product and tells the brand to archive it)
// carry information we cannot reconstruct from a status alone, so those pass through verbatim.
// The untranslated string is always preserved on FetchError.serverMessage for logs.

const GENERIC = 'Ein Fehler ist aufgetreten.';
const SERVER_ERROR = 'Serverfehler. Bitte versuche es später erneut.';

// Infra-layer statuses: the backend message is boilerplate, so ours is strictly better.
const BY_STATUS: Record<number, string> = {
  401: 'Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.',
  403: 'Dafür fehlt dir die Berechtigung.',
  405: 'Diese Aktion ist hier nicht möglich.',
  406: 'Dieses Antwortformat wird nicht unterstützt.',
  415: 'Das Format der Anfrage wird nicht unterstützt.',
};

// Stable backend failure codes. These are the whole set the backend ships today: the PRODUCT_*
// ones come from DELETE /products/delete/{id}, the PAYMENT_* ones and TOTAL_CHANGED from POST /orders. Copy is ours — the backend `message` is English
// and explicitly reworded over time, so it is never shown for a code we recognise.
//
// `remedy` drives which way out the UI offers, so a caller never invents an action the backend
// has already ruled out (a product that has been ordered can never be deleted, so offering
// "delete the listings and retry" there would be a dead end).
export type ApiErrorCode = 'PRODUCT_HAS_ORDERS' | 'PRODUCT_HAS_LISTINGS' | 'PRODUCT_REFERENCED'
  | 'PAYMENT_DECLINED' | 'PAYMENT_UNCLEAR' | 'TOTAL_CHANGED';

export type ErrorRemedy = 'archive' | 'delete-listings' | 'support';

export const ERROR_CODE_COPY: Record<ApiErrorCode, { message: string; remedies: ErrorRemedy[] }> = {
  PRODUCT_HAS_ORDERS: {
    message:
      'Dieses Produkt wurde bereits bestellt und kann deshalb nicht mehr gelöscht werden. ' +
      'Archiviere es stattdessen — es verschwindet aus dem Shop, die Bestellhistorie bleibt erhalten.',
    remedies: ['archive'],
  },
  PRODUCT_HAS_LISTINGS: {
    message:
      'Für dieses Produkt gibt es noch Listings. Lösche zuerst die Listings und versuche es ' +
      'erneut — oder archiviere das Produkt.',
    remedies: ['delete-listings', 'archive'],
  },
  PRODUCT_REFERENCED: {
    message:
      'Dieses Produkt ist noch an anderer Stelle verknüpft und lässt sich nicht selbst löschen. ' +
      'Bitte wende dich an den Support.',
    remedies: ['support'],
  },
  PAYMENT_DECLINED: {
    message:
      'Die Zahlung mit Apple Pay wurde abgelehnt. Bitte versuche es erneut oder wähle eine andere ' +
      'Zahlungsart.',
    remedies: [],
  },
  PAYMENT_UNCLEAR: {
    message:
      'Wir konnten deine Zahlung nicht bestätigen. Bitte prüfe deine Bestellungen und deine E-Mails, ' +
      'bevor du es erneut versuchst.',
    remedies: [],
  },
  TOTAL_CHANGED: {
    message:
      'Der Preis hat sich geändert. Es wurde nichts bestellt. Bitte prüfe den neuen Gesamtbetrag ' +
      'und bestelle dann erneut.',
    remedies: [],
  },
};

export function errorRemedies(code?: string): ErrorRemedy[] {
  if (!code) return [];
  return ERROR_CODE_COPY[code as ApiErrorCode]?.remedies ?? [];
}

// A brand cannot archive a product that Enunas blocked, so there the archive is no way out.
const BLOCKED_PRODUCT_COPY: Partial<typeof ERROR_CODE_COPY> = {
  PRODUCT_HAS_ORDERS: {
    message:
      'Dieses Produkt wurde bereits bestellt und kann deshalb nicht mehr gelöscht werden. ' +
      'Enunas hat es gesperrt oder abgelehnt, deshalb ist es nicht im Shop.',
    remedies: [],
  },
  PRODUCT_HAS_LISTINGS: {
    message: 'Für dieses Produkt gibt es noch Listings. Lösche zuerst die Listings und versuche es erneut.',
    remedies: ['delete-listings'],
  },
};

/** Why a brand's product could not be deleted, null for a code without copy. */
export function productDeleteError(code: string | undefined, productStatus: string | undefined) {
  const blocked = productStatus === 'SUSPENDED' || productStatus === 'REJECTED';
  return (blocked && BLOCKED_PRODUCT_COPY[code as ApiErrorCode]) || ERROR_CODE_COPY[code as ApiErrorCode] || null;
}

/** Why a variant could not be deleted. A price or an order still points to it: the backend has no code for that. */
export function variantDeleteErrorMessage(status: number | undefined, serverMessage: string | undefined): string {
  if (status === 409 && serverMessage === 'Data integrity violation') {
    return 'Diese Variante hat noch einen Preis oder wurde schon bestellt. Gehe zurück zu deinen Produkten und ' +
      'lösche unter „Bearbeiten“ in der „Preisgestaltung“ zuerst den Preis der Variante. Dann kannst du sie löschen. ' +
      'Wurde sie schon bestellt, bleibt sie bestehen: Setze dann stattdessen ihren Bestand auf 0.';
  }
  if (status === 409) return germanErrorMessage(status, serverMessage);
  return 'Die Variante konnte nicht gelöscht werden. Bitte lade die Seite neu und versuche es erneut.';
}

const CONCURRENT_EDIT =
  'Der Eintrag wurde zwischenzeitlich geändert. Bitte lade die Seite neu und versuche es erneut.';

export function germanErrorMessage(
  status: number,
  serverMessage?: string | null,
  code?: string | null,
): string {
  // A recognised code is the most specific thing we have and outranks both the status copy and
  // the backend message. An unrecognised one is a generic failure — the set grows, and guessing
  // at an unknown code's meaning from its English message is exactly what `code` exists to stop.
  if (code) {
    const known = ERROR_CODE_COPY[code as ApiErrorCode];
    if (known) return known.message;
    return BY_STATUS[status] ?? (status >= 500 ? SERVER_ERROR : GENERIC);
  }

  const fixed = BY_STATUS[status];
  if (fixed) return fixed;

  // 409 covers two very different things: an optimistic-locking clash (boilerplate English,
  // worth translating) and a domain refusal that names the record and the way out (keep it).
  if (status === 409) {
    if (serverMessage && /modified concurrently/i.test(serverMessage)) return CONCURRENT_EDIT;
    return serverMessage || CONCURRENT_EDIT;
  }

  if (status >= 500) return SERVER_ERROR;

  return serverMessage || GENERIC;
}

// Domain-specific error messages for POST /admin/orders/{id}/cancel.
// `serverMessage` is the backend error message.
// `httpStatus` decides, 0 when there was no answer.
export function cancelOrderErrorMessage(
  orderStatus: string | undefined,
  serverMessage: string,
  httpStatus: number,
): string {
  // 400: the refund call failed or timed out, or Mollie sent no refund id. The order was not
  // cancelled, but the refund may exist.
  if (httpStatus === 400) {
    return 'Mollie hat die Erstattung nicht bestätigt — die Bestellung wurde NICHT storniert. Bitte zuerst in Mollie prüfen, dann erneut versuchen.';
  }

  // Here even the cancel may have worked.
  if (httpStatus === 0 || httpStatus >= 500) {
    return 'Keine klare Antwort vom Server. Storno und Erstattung können trotzdem schon ausgeführt sein. Bitte die Seite neu laden und in Mollie prüfen, erst dann erneut versuchen.';
  }

  // 409 after the refund went out: the order changed meanwhile. The backend sends no code for it,
  // only this sentence. If it is ever reworded, its own message is shown, which is still true.
  if (httpStatus === 409 && serverMessage.includes('The refund was issued and recorded')) {
    return 'Die Erstattung wurde ausgelöst, aber die Bestellung wurde NICHT storniert. Bitte nicht erneut versuchen, sondern die Bestellung prüfen.';
  }

  // Any other 409: cannot cancel (already shipped, already refunded, etc). Pass through verbatim.
  if (serverMessage) {
    return serverMessage;
  }

  return GENERIC;
}

// Domain-specific error messages for POST /admin/orders/{id}/cancel-items.
export function cancelItemsErrorMessage(status: number, serverMessage: string): string {
  switch (status) {
    // Unknown item / item of another order / mixed brands / invalid body, OR Mollie
    // definitively rejected the refund — either way nothing was cancelled, retry is safe.
    case 400: return serverMessage || 'Ungültige Anfrage — die Artikel wurden NICHT storniert.';
    // Order not cancellable/not paid, item has no recorded paid amount, brand already shipped,
    // item already cancelled/being cancelled, OR the refund outcome is unknown and the items
    // are now PENDING — the caller reloads the order so a PENDING item becomes visible.
    case 409: return serverMessage || 'Status-Konflikt — bitte Bestellung neu laden.';
    default: return serverMessage || 'Stornierung der Artikel fehlgeschlagen.';
  }
}

// Domain-specific error messages for POST /admin/orders/{id}/cancel-items/reconcile.
export function reconcileCancelErrorMessage(status: number, serverMessage: string): string {
  switch (status) {
    // Claim under 5 minutes old, already settled, claim key not on this order, missing
    // refundId for RECORD, or the refundId is already used by another refund.
    case 409: return serverMessage || 'Die Klärung ist noch nicht möglich — bitte erneut versuchen.';
    default: return serverMessage || 'Aktion fehlgeschlagen.';
  }
}

/** Customer return request (POST /orders/{id}/return). */
export function returnRequestErrorMessage(status: number): string {
  switch (status) {
    case 400: return 'Diese Menge kann nicht mehr zurückgegeben werden. Bitte lade die Seite neu.'
    case 403: return 'Diese Bestellung gehört nicht zu deinem Konto.'
    case 409: return 'Für diesen Artikel ist gerade keine Retoure möglich — er ist bereits vollständig zurückgegeben, die Rückgabefrist ist abgelaufen oder die Retoure dieser Marke wird noch bearbeitet. Läuft deine Frist noch? Dann schreib uns an info@enunas.com, welche Artikel du widerrufst. Das genügt.'
    default:  return 'Retoure konnte nicht angemeldet werden. Bitte versuche es später erneut. Eilt es? Schreib uns an info@enunas.com, welche Artikel du widerrufst.'
  }
}

/** Brand application, e-mail code (POST /brandpartner/verify). That page says "Sie". */
export function brandVerifyErrorMessage(status: number): string {
  switch (status) {
    case 400:
    case 404: return 'Dieser Code ist nicht richtig. Bitte prüfen Sie die E-Mail und geben Sie ihn noch einmal ein.'
    case 409: return 'Dieser Code ist abgelaufen oder Ihre E-Mail ist schon bestätigt. Fordern Sie einen neuen Code an oder loggen Sie sich ein.'
    default:  return 'Die Bestätigung hat nicht geklappt. Bitte versuchen Sie es später erneut.'
  }
}

// Sign-up and brand application answer 400 for a taken e-mail or name too; only the text tells them apart.
const EMAIL_TAKEN = 'Email already registered'

/** Customer sign-up (POST /auth/signup). */
export function signupErrorMessage(status: number | undefined, serverMessage: string | undefined): string {
  if (serverMessage === EMAIL_TAKEN) return 'Zu dieser E-Mail gibt es schon ein Konto. Bitte melde dich an.'
  if (status === 400) return 'Bitte prüfe E-Mail und Passwort. Das Passwort braucht mindestens 8 Zeichen.'
  return 'Die Registrierung hat nicht geklappt. Bitte versuche es später erneut.'
}

/** Password change in the account settings. */
export function passwordChangeErrorMessage(status: number | undefined): string {
  return status !== undefined && status >= 400 && status < 500 && status !== 429
    ? 'Das aktuelle Passwort stimmt nicht oder das neue ist nicht erlaubt.'
    : 'Das Passwort konnte nicht geändert werden. Bitte versuche es später erneut.'
}

/** Brand application (POST /brandpartner/apply). That page says "Sie". */
export function brandApplyErrorMessage(status: number, serverMessage: string | undefined): string {
  if (serverMessage === EMAIL_TAKEN) return 'Zu dieser E-Mail gibt es schon ein Konto. Bitte nehmen Sie eine andere E-Mail oder loggen Sie sich ein.'
  // "Brand name already taken: X" and "Brand name produces an invalid or already-taken URL slug. …"
  if (serverMessage?.startsWith('Brand name ')) return 'Diesen Markennamen gibt es schon oder er ist nicht möglich. Bitte wählen Sie einen anderen Namen.'
  if (status === 400) return 'Bitte prüfen Sie Ihre Angaben. Das Passwort braucht mindestens 8 Zeichen.'
  return 'Die Bewerbung konnte nicht gesendet werden. Bitte versuchen Sie es später erneut.'
}
