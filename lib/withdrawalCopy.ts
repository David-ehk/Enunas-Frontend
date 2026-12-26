// All wording of the withdrawal function ("Vertrag widerrufen", ISS-0013). PLACEHOLDERS until the
// lawyer has reviewed them — keep every string here so it changes in one place.
export const withdrawalCopy = {
  labels: {
    action: 'Vertrag widerrufen',
    confirm: 'Widerruf bestätigen',
    received: 'Dein Widerruf ist eingegangen',
  },
  groups: {
    recorded: 'Dein Widerruf ist erfasst. Wir melden uns zur Erstattung bzw. Rücksendung.',
    // {returnNumbers} is replaced with the comma-separated return numbers.
    returning: 'Rücksendung angelegt: {returnNumbers}. Die Anleitung zur Rücksendung findest du in der Bestätigungs-E-Mail.',
  },
  status: {
    NOT_SHIPPED: 'noch nicht versendet, wir fragen bei der Marke nach',
    SHIPPED: 'unterwegs',
    DELIVERED: 'zugestellt, Rücksendung folgt',
  },
  // {date} is replaced with the formatted deadline.
  reason: {
    CANCELLED: 'Storniert',
    ALREADY_WITHDRAWN: 'Bereits widerrufen',
    ALREADY_RETURNED: 'Bereits zurückgegeben',
    DEADLINE_PASSED: 'Widerrufsfrist abgelaufen am {date}',
    unknown: 'Nicht widerrufbar',
  },
  page: {
    title: 'Vertrag widerrufen',
    intro: 'Gib deine Bestellnummer und die E-Mail-Adresse der Bestellung ein. Du brauchst dafür kein Kundenkonto.',
    orderNumber: 'Bestellnummer',
    email: 'E-Mail',
    note: 'Anmerkung (optional)',
    lookup: 'Bestellung suchen',
    instruction: 'Widerrufsbelehrung und Muster-Widerrufsformular',
    pickItems: 'Welche Artikel möchtest du widerrufen?',
    lateHint: 'Ist die Frist für einen Artikel abgelaufen und du möchtest ihn trotzdem zurückgeben? Oder stimmt das Datum nicht? Schreib uns an info@enunas.com, welche Artikel du meinst.',
    next: 'Weiter',
    back: 'Zurück',
    summary: 'Dein Widerruf im Überblick',
    noteLabel: 'Deine Anmerkung',
    nameLabel: 'Name',
    receiptTo: 'Eingangsbestätigung an',
    waiting: 'Bitte warten…',
    confirmationMail: 'Wir haben dir eine Bestätigung per E-Mail geschickt.',
    orderLabel: 'Bestellung',
    quantity: 'Menge',
  },
  errors: {
    notFound: 'Wir finden keine Bestellung zu diesen Angaben.',
    unpaid: 'Die Bestellung ist noch nicht bezahlt. Möchtest du sie trotzdem widerrufen, schreib uns an info@enunas.com. Das genügt.',
    notStored: 'Dein Widerruf konnte hier nicht gespeichert werden. Schreib uns bitte an info@enunas.com, welche Artikel du widerrufst. Das genügt.',
    blocked: 'Mindestens ein Artikel kann nicht widerrufen werden.',
    tooMany: 'Zu viele Versuche, bitte später erneut.',
    generic: 'Etwas ist schiefgelaufen. Bitte versuche es erneut.',
    // Follows tooMany and generic on the customer's page only: the admin page shows generic too.
    urgent: 'Eilt es? Schreib uns an info@enunas.com, welche Artikel du widerrufst.',
  },
  brand: {
    badge: {
      open: 'Storniert (Widerruf)',
      refundRunning: 'Storniert, Erstattung läuft',
      refunded: 'Storniert, erstattet',
      returnExpected: 'Versendet, Rücksendung erwartet',
      returnReceived: 'Rücksendung erhalten',
      returnRefunded: 'Zurückgegeben, erstattet',
    },
    confirmNotShipped: 'Du bestätigst, dass diese Artikel nicht versendet wurden. Danach kannst du sie nicht mehr versenden.',
    notShippedSaved: 'Danke, wir kümmern uns um die Erstattung.',
    answerNeeded: 'Widerruf: bitte beantworten',
  },
  admin: {
    refunded: 'erstattet',
    refundUnclear: 'Erstattung ungeklärt, bitte in der Bestellung klären',
    // {date} is replaced with the formatted refund deadline.
    refundDue: 'Erstattung fällig bis {date}',
    refundConfirmAnswered: 'Die Marke hat bestätigt, dass nichts versendet wurde. Jetzt erstatten?',
    refundConfirmUnanswered: 'Die Marke hat noch nicht geantwortet. Wenn das Paket schon unterwegs ist, verlierst du Ware und Geld. Trotzdem erstatten?',
    notShippedConfirmed: 'Nicht versendet: kann erstattet werden',
    awaitingBrand: 'Wartet auf Antwort der Marke',
    awaitingReturn: 'Versendet: auf Rücksendung warten',
    returnReceived: 'Rücksendung erhalten: unter Rückgaben erstatten',
    notFound: 'Dieser Widerruf existiert nicht mehr. Die Liste wird neu geladen.',
    refundFailed: 'Erstattung fehlgeschlagen. Bitte versuche es erneut.',
  },
} as const
