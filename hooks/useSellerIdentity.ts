'use client'

import { useState } from 'react'
import { FetchError } from '@/lib/api/fetcher'
import {
  IDENTITY_REQUIRED, identityErrors, identityServerErrors,
  type IdentityField, type IdentityForm,
} from '@/lib/brandSettingsValidation'

/**
 * Form state for the seller identity block, shared by onboarding and vendor settings:
 * client validation and the mapping of the backend's 400 "missing: ..." onto field errors.
 */
export function useSellerIdentity(initial: IdentityForm | (() => IdentityForm)) {
  const [identity, setIdentity] = useState<IdentityForm>(initial)
  const [errs, setErrs] = useState<Partial<Record<IdentityField, string>>>({})
  const [banner, setBanner] = useState(false)

  /** Runs client validation, shows its errors; true when the form may be submitted. */
  function validate(country: string): boolean {
    const e = identityErrors(identity, new Date().toISOString().slice(0, 10), country, IDENTITY_REQUIRED)
    setErrs(e)
    setBanner(false)
    return Object.keys(e).length === 0
  }

  /**
   * Applies a rejected submit. Returns how many missing names the form has no field for
   * (null when the error was not an identity 400). The banner shows for known fields, and for
   * unknown ones only when `bannerOnUnknown`.
   */
  function applyServerError(err: unknown, bannerOnUnknown = false): { known: boolean; unknownCount: number } | null {
    if (!(err instanceof FetchError) || err.status !== 400) return null
    const { fieldErrors, unknownCount } = identityServerErrors(err.serverMessage ?? '')
    const known = Object.keys(fieldErrors).length > 0
    if (!known && unknownCount === 0) return null
    if (known || bannerOnUnknown) {
      setBanner(true)
      setErrs(fieldErrors)
    }
    return { known, unknownCount }
  }

  return { identity, setIdentity, errs, banner, validate, applyServerError }
}
