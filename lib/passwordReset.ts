// The backend mails a 6-digit code (not a link); new passwords need at least 8 characters.
// Since ISS-0029 the code only works together with the email it was sent to, so the email is
// checked too.
export function validateResetInput({ email, code, password, repeat }: { email: string; code: string; password: string; repeat: string }): string | null {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Bitte gib die E-Mail-Adresse deines Kontos ein.'
  if (!/^\d{6}$/.test(code.trim())) return 'Bitte gib den 6-stelligen Code aus der E-Mail ein.'
  if (password.length < 8) return 'Das Passwort braucht mindestens 8 Zeichen.'
  if (password !== repeat) return 'Die Passwörter stimmen nicht überein.'
  return null
}

// The backend answers every wrong, expired or burned code with the same 400, on purpose.
export function resetErrorMessage(status: number | undefined): string {
  if (status === 400) return 'Der Code ist ungültig oder abgelaufen. Fordere einen neuen an.'
  if (status === 429) return 'Zu viele Versuche. Bitte warte einen Moment und versuche es erneut.'
  return 'Das Passwort konnte nicht gespeichert werden. Bitte versuche es später erneut.'
}
