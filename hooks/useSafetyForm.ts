import { useState } from 'react'
import {
  EMPTY_SAFETY_FORM, safetyPatch, validateSafetyForm, type SafetyForm,
} from '@/lib/productSafetyForm'
import { safetyServerError } from '@/lib/safetyServerErrors'

/** Form state + validation + 400 field-error handling shared by every safety editor. */
export function useSafetyForm(initial: SafetyForm = EMPTY_SAFETY_FORM) {
  const [value, setValue] = useState<SafetyForm>(initial)
  const [errors, setErrors] = useState<Record<string, string>>({})

  /** Runs validation, stores the errors, returns true when the form is valid. */
  function validate(): boolean {
    const errs = validateSafetyForm(value)
    setErrors(errs)
    return Object.keys(errs).length === 0
  }

  /** If `e` is a 400 naming a safety field, shows it on that field and returns the banner text. */
  function applyServerError(e: unknown): string | null {
    const r = safetyServerError(e)
    if (!r) return null
    setErrors(r.fieldErrors)
    return r.banner
  }

  function reset(next: SafetyForm = EMPTY_SAFETY_FORM) {
    setValue(next)
    setErrors({})
  }

  return {
    value, setValue, errors, validate, applyServerError, reset,
    patch: (base: Partial<SafetyForm> = {}) => safetyPatch(value, base),
  }
}
