'use client'

import { useState } from 'react'
import { adminApi } from '@/lib/api'
import { publicBrandApi } from '@/lib/api/modules/publicBrandApi'
import type { AdminBrand } from '@/types/api'
import { parseFreeShippingThreshold } from '@/lib/brandSettingsValidation'
import { ownShippingCost } from '@/lib/pricing'
import { fmtEur } from './shared'
import { FLabel, FInput } from './brandFormFields'

export type ShippingPatch = Pick<AdminBrand, 'shippingCost' | 'freeShippingThreshold' | 'originCountry' | 'avgShippingDays'>

// Form-string mirror of SetShippingProfileDto. shippingCost is kept as a string so the form can
// tell "left blank" (→ null, not configured) apart from "typed 0" (→ explicit free shipping) —
// collapsing those into one falsy value would lose a meaningful distinction.
interface ShippingDraft {
  shippingCost: string
  freeShippingThreshold: string
  originCountry: string
  avgShippingDays: string
}

export default function BrandShippingProfile({ brand, onSaved }: { brand: AdminBrand; onSaved: (brandId: string, patch: ShippingPatch) => void }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<ShippingDraft>({ shippingCost: '', freeShippingThreshold: '', originCountry: 'DE', avgShippingDays: '' })
  const [saving, setSaving] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    const country = draft.originCountry.trim().toUpperCase()
    if (country.length !== 2) {
      setError('Herkunftsland muss ein 2-stelliger Ländercode sein (z. B. DE).')
      return
    }
    const daysRaw = draft.avgShippingDays.trim()
    const avgShippingDays = daysRaw === '' ? NaN : Number(daysRaw)
    if (!Number.isFinite(avgShippingDays) || avgShippingDays < 0) {
      setError('Ø Versandtage sind erforderlich (Zahl ≥ 0).')
      return
    }
    const costRaw = draft.shippingCost.trim()
    // Blank is a deliberate choice — it unsets the override and falls back to the platform
    // default — not an error, and not the same as "0" (explicit free shipping).
    const shippingCost = costRaw === '' ? null : Number(costRaw)
    if (shippingCost != null && (!Number.isFinite(shippingCost) || shippingCost < 0)) {
      setError('Versandkosten dürfen nicht negativ sein.')
      return
    }

    const parsedThreshold = parseFreeShippingThreshold(draft.freeShippingThreshold)
    if (!parsedThreshold.ok) {
      setError('Kostenloser Versand ab: mindestens 0,01 € oder leer lassen.')
      return
    }
    const freeShippingThreshold = parsedThreshold.value

    setSaving(true)
    setError(null)
    try {
      await adminApi.brands.setShippingProfile(brand.id, { shippingCost, freeShippingThreshold, originCountry: country, avgShippingDays })
      // Full-replace PATCH; response doesn't echo the shipping fields back — same gap as
      // setPayoutProfile — so show what was actually sent, not a round-trip confirmation.
      onSaved(brand.id, { shippingCost, freeShippingThreshold, originCountry: country, avgShippingDays })
      setEditing(false)
    } catch {
      setError('Speichern fehlgeschlagen — bitte Eingaben prüfen und erneut versuchen.')
    } finally { setSaving(false) }
  }

  const asDraft = (cost: number | null | undefined, threshold: number | null | undefined) => ({
    shippingCost: cost != null ? String(cost) : '',
    freeShippingThreshold: threshold != null ? String(threshold) : '',
  })

  // GET /admin/brands does not return the profile; read it from the public profile so the
  // full-replace PATCH does not wipe it. null = unknown, and saving is then blocked (loadFailed).
  async function loadCurrent() {
    const p = await publicBrandApi.getShippingOrNull(brand.brandName)
    return p && { cost: ownShippingCost(p.cost), threshold: p.freeShippingThreshold }
  }

  async function startEditing() {
    setError(null)
    setLoadFailed(false)
    let cost = brand.shippingCost
    let threshold = brand.freeShippingThreshold
    if (cost === undefined || threshold === undefined) {
      const current = await loadCurrent()
      if (!current) setLoadFailed(true)
      if (cost === undefined) cost = current?.cost
      if (threshold === undefined) threshold = current?.threshold
    }
    setEditing(true)
    setDraft({
      ...asDraft(cost, threshold),
      originCountry: brand.originCountry ?? 'DE',
      avgShippingDays: brand.avgShippingDays != null ? String(brand.avgShippingDays) : '',
    })
  }

  async function reload() {
    const current = await loadCurrent()
    if (!current) return
    setDraft(d => ({ ...d, ...asDraft(current.cost, current.threshold) }))
    setLoadFailed(false)
  }

  return (
      <div className="pt-4 mt-4 border-t border-[#EBEBEB]">
        <div className="flex items-center justify-between mb-3">
          <p className="text-[10px] uppercase tracking-[0.12em] text-[#9B9B9B] font-medium">Versandprofil</p>
          {!editing && (
            <button
              onClick={startEditing}
              className="text-[11px] font-medium hover:underline transition-all duration-200"
              style={{ color: '#370E4D', fontFamily: 'var(--font-league-spartan)' }}
            >
              Bearbeiten
            </button>
          )}
        </div>
  
        {editing ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <FLabel>Versandkosten (€)</FLabel>
                <FInput
                  value={draft.shippingCost}
                  onChange={v => setDraft(d => ({ ...d, shippingCost: v }))}
                  placeholder="leer = Plattform-Standard"
                />
                <p className="text-[10px] text-[#9B9B9B] mt-1" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                  Leer = Plattform-Standard (5,00 €) · 0 = kostenlos · &gt;0 = Pauschale
                </p>
              </div>
              <div>
                <FLabel>Kostenloser Versand ab (€)</FLabel>
                <FInput
                  value={draft.freeShippingThreshold}
                  onChange={v => setDraft(d => ({ ...d, freeShippingThreshold: v }))}
                  placeholder="leer = keine Grenze"
                />
              </div>
              <div>
                <FLabel>Herkunftsland</FLabel>
                <FInput
                  value={draft.originCountry}
                  onChange={v => setDraft(d => ({ ...d, originCountry: v.toUpperCase().slice(0, 2) }))}
                  placeholder="DE"
                />
              </div>
              <div>
                <FLabel>Ø Versandtage</FLabel>
                <FInput
                  value={draft.avgShippingDays}
                  onChange={v => setDraft(d => ({ ...d, avgShippingDays: v }))}
                  placeholder="3"
                />
              </div>
            </div>
            {loadFailed && (
              <p className="text-[11px] font-medium" style={{ fontFamily: 'var(--font-league-spartan)', color: '#8B1E3F' }}>
                Aktuelle Werte konnten nicht geladen werden.{' '}
                <button
                  type="button"
                  className="underline"
                  onClick={reload}
                >
                  Erneut laden
                </button>
              </p>
            )}
            {error && (
              <p className="text-[11px] font-medium" style={{ fontFamily: 'var(--font-league-spartan)', color: '#8B1E3F' }}>
                {error}
              </p>
            )}
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => { setEditing(false); setError(null) }}
                className="h-7 px-3.5 rounded-lg text-[11px] font-medium text-[#6B6B6B] border border-[#E8E8E8] hover:bg-[#F5F5F0] transition-all duration-200"
                style={{ fontFamily: 'var(--font-league-spartan)' }}
              >
                Abbrechen
              </button>
              <button
                onClick={() => save()}
                disabled={saving || loadFailed}
                className="h-7 px-3.5 rounded-lg text-[11px] font-medium text-white transition-all duration-200 disabled:opacity-40"
                style={{ fontFamily: 'var(--font-league-spartan)', background: '#370E4D' }}
              >
                {saving ? 'Speichert…' : 'Speichern'}
              </button>
            </div>
          </div>
        ) : brand.shippingCost !== undefined || brand.originCountry || brand.avgShippingDays != null ? (
          <div className="grid grid-cols-3 gap-3">
            <div>
              <p className="text-[10px] uppercase tracking-[0.10em] text-[#9B9B9B] font-medium mb-1"
                style={{ fontFamily: 'var(--font-league-spartan)' }}>Versandkosten</p>
              <p className="text-[12px] text-[#0A0A0A]">
                {brand.shippingCost == null ? 'Standard (nicht konfiguriert)' : brand.shippingCost === 0 ? 'Kostenlos' : fmtEur(brand.shippingCost)}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-[0.10em] text-[#9B9B9B] font-medium mb-1"
                style={{ fontFamily: 'var(--font-league-spartan)' }}>Herkunftsland</p>
              <p className="text-[12px] text-[#0A0A0A]">{brand.originCountry || '—'}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-[0.10em] text-[#9B9B9B] font-medium mb-1"
                style={{ fontFamily: 'var(--font-league-spartan)' }}>Ø Versandtage</p>
              <p className="text-[12px] text-[#0A0A0A]">{brand.avgShippingDays ?? '—'}</p>
            </div>
          </div>
        ) : (
          <p className="text-[11px] text-[#9B9B9B] italic">Kein Versandprofil hinterlegt — klicken Sie auf Bearbeiten, um eines einzurichten.</p>
        )}
      </div>
  )
}
