// The backend mails a 6-digit code (not a link); new passwords need at least 8 characters.
export function validateResetInput({ code, password, repeat }: { code: string; password: string; repeat: string }): string | null {
  if (!/^\d{6}$/.test(code.trim())) return 'Bitte gib den 6-stelligen Code aus der E-Mail ein.'
  if (password.length < 8) return 'Das Passwort braucht mindestens 8 Zeichen.'
  if (password !== repeat) return 'Die Passwörter stimmen nicht überein.'
  return null
}
