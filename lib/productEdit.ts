/** For a listing update the backend keeps the sale when the field is absent; only 0 removes it. */
export function saleUpdateValue(dp: number | null): number {
  return dp ?? 0
}

const REQUIRED_TEXT = {
  description: 'Beschreibung',
  material: 'Material',
  careInstructions: 'Pflegehinweise',
  originCountry: 'Herkunftsland',
} as const

type TextKey = keyof typeof REQUIRED_TEXT

/**
 * The backend rejects blank required texts on update. Older products may have none, so a field that
 * was empty before is left out; a filled one that got emptied is reported instead of silently kept.
 */
export function requiredTextPatch(
  form: Partial<Record<TextKey, string>>,
  stored: Partial<Record<TextKey, string | null>>,
): { patch: Partial<Record<TextKey, string>>; emptied: string[] } {
  const patch: Partial<Record<TextKey, string>> = {}
  const emptied: string[] = []
  for (const key of Object.keys(REQUIRED_TEXT) as TextKey[]) {
    const value = form[key]
    if (value === undefined) continue
    if (value.trim()) patch[key] = value
    else if (stored[key]?.trim()) emptied.push(REQUIRED_TEXT[key])
  }
  return { patch, emptied }
}
