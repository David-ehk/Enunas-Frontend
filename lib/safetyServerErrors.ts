import { FetchError } from '@/lib/api'
import { namesAfter } from '@/lib/api/serverMessages'
import { SAFETY_BANNER, isSafetyFieldKey } from '@/lib/productSafetyForm'

export function validationField(serverMessage: string): string | null {
  const m = /^(?:operators\.)?(\w+):/.exec(serverMessage.trim())
  if (!m) return null
  return isSafetyFieldKey(m[1]) ? m[1] : null
}

export const SAFETY_INVALID_FIELD = 'Ungültiger Wert. Bitte prüfen.'

export function safetyServerError(e: unknown): { fieldErrors: Record<string, string>; banner: string } | null {
  if (!(e instanceof FetchError) || e.status !== 400) return null
  const field = validationField(e.serverMessage ?? '')
  return field ? { fieldErrors: { [field]: SAFETY_INVALID_FIELD }, banner: SAFETY_BANNER } : null
}

export function parseMissingSafety(serverMessage: string): string[] {
  return namesAfter(serverMessage, 'Produktsicherheitsangaben unvollständig:')
}
