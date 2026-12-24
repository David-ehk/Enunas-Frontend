'use client'

import { useState } from 'react'
import { adminApi } from '@/lib/api'
import type { AdminBrand } from '@/types/api'
import { parseFreeShippingThreshold } from '@/lib/brandSettingsValidation'
import { EURO_INPUT_ERROR, parseEuroInput } from '@/lib/euroInput'
import { fmtEur } from './shared'
import { FLabel, FInput } from './brandFormFields'

export type ShippingPatch = Pick<AdminBrand, 'shippingProfile'>

// Form-string mirror of SetShippingProfileDto. shippingCost is kept as a string so the form can
// tell "left blank" (→ null, not configured) apart from "typed 0" (→ explicit free shipping) —
// collapsing those into one falsy value would lose a meaningful distinction.
interface ShippingDraft {
  shippingCost: string
  freeShippingThreshold: string
  originCountry: string
}

export default function BrandShippingProfile({ brand, onSaved }: { brand: AdminBrand; onSaved: (brandId: string, patch: ShippingPatch) => void }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<ShippingDraft>({ shippingCost: '', freeShippingThreshold: '', originCountry: 'DE' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    const country = draft.originCountry.trim().toUpperCase()
    if (country.length !== 2) {
      setError('Herkunftsland muss ein 2-stelliger Ländercode sein (z. B. DE).')
      return
    }
    const costRaw = draft.shippingCost.trim()
    // Blank is a deliberate choice — it unsets the override and falls back to the platform
    // default — not an error, and not the same as "0" (explicit free shipping).
    const shippingCost = costRaw === '' ? null : parseEuroInput(costRaw)
    if (costRaw !== '' && shippingCost === null) {
      setError(`Versandkosten: ${EURO_INPUT_ERROR}`)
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
      const updated = await adminApi.brands.setShippingProfile(brand.id, { shippingCost, freeShippingThreshold, originCountry: country })
      onSaved(brand.id, { shippingProfile: updated.shippingProfile })
      setEditing(false)
    } catch {
      setError('Speichern fehlgeschlagen — bitte Eingaben prüfen und erneut versuchen.')
    } finally { setSaving(false) }
  }

  // The full-replace PATCH would wipe whatever the form does not show, so saving is blocked when
  // the brand list did not deliver the stored profile.
  const stored = brand.shippingProfile

  function startEditing() {
    setError(null)
    setEditing(true)
    setDraft({
      shippingCost: stored?.shippingCost != null ? String(stored.shippingCost) : '',
      freeShippingThreshold: stored?.freeShippingThreshold != null ? String(stored.freeShippingThreshold) : '',
      originCountry: stored?.originCountry ?? 'DE',
    })
  }

  return (
      <div className="pt-4 mt-4 border-t border-[#EBEBEB]">
        <div className="flex items-center justify-between mb-3">
          <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] font-medium">Versandprofil</p>
          {!editing && (
            <button
              onClick={startEditing}
              className="text-[12px] font-medium hover:underline transition-all duration-200"
              style={{ color: '#370E4D', fontFamily: 'var(--font-league-spartan)' }}
            >
              Bearbeiten
            </button>
          )}
        </div>
  
        {editing ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <FLabel>Versandkosten (€)</FLabel>
                <FInput
                  value={draft.shippingCost}
                  onChange={v => setDraft(d => ({ ...d, shippingCost: v }))}
                  placeholder="leer = Plattform-Standard"
                />
                <p className="text-[12px] text-[#6B6B6B] mt-1" style={{ fontFamily: 'var(--font-league-spartan)' }}>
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
            </div>
            {!stored && (
              <p className="text-[12px] font-medium" style={{ fontFamily: 'var(--font-league-spartan)', color: '#8B1E3F' }}>
                Die gespeicherten Werte wurden nicht geladen. Bitte die Seite neu laden.
              </p>
            )}
            {error && (
              <p className="text-[12px] font-medium" style={{ fontFamily: 'var(--font-league-spartan)', color: '#8B1E3F' }}>
                {error}
              </p>
            )}
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => { setEditing(false); setError(null) }}
                className="h-7 px-3.5 rounded-lg text-[12px] font-medium text-[#6B6B6B] border border-[#E8E8E8] hover:bg-[#F5F5F0] transition-all duration-200"
                style={{ fontFamily: 'var(--font-league-spartan)' }}
              >
                Abbrechen
              </button>
              <button
                onClick={() => save()}
                disabled={saving || !stored}
                className="h-7 px-3.5 rounded-lg text-[12px] font-medium text-white transition-all duration-200 disabled:opacity-40"
                style={{ fontFamily: 'var(--font-league-spartan)', background: '#370E4D' }}
              >
                {saving ? 'Speichert…' : 'Speichern'}
              </button>
            </div>
          </div>
        ) : stored && (stored.shippingCost != null || stored.originCountry || stored.avgShippingDays != null) ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <p className="text-[12px] uppercase tracking-[0.10em] text-[#6B6B6B] font-medium mb-1"
                style={{ fontFamily: 'var(--font-league-spartan)' }}>Versandkosten</p>
              <p className="text-[13px] text-[#0A0A0A]">
                {stored.shippingCost == null ? 'Standard (nicht konfiguriert)' : stored.shippingCost === 0 ? 'Kostenlos' : fmtEur(stored.shippingCost)}
              </p>
            </div>
            <div>
              <p className="text-[12px] uppercase tracking-[0.10em] text-[#6B6B6B] font-medium mb-1"
                style={{ fontFamily: 'var(--font-league-spartan)' }}>Herkunftsland</p>
              <p className="text-[13px] text-[#0A0A0A]">{stored.originCountry || '—'}</p>
            </div>
            <div>
              <p className="text-[12px] uppercase tracking-[0.10em] text-[#6B6B6B] font-medium mb-1"
                style={{ fontFamily: 'var(--font-league-spartan)' }}>Ø Versandtage (von der Marke)</p>
              <p className="text-[13px] text-[#0A0A0A]">{stored.avgShippingDays ?? '—'}</p>
            </div>
          </div>
        ) : (
          <p className="text-[12px] text-[#6B6B6B] italic">Kein Versandprofil hinterlegt — klicken Sie auf Bearbeiten, um eines einzurichten.</p>
        )}
      </div>
  )
}
