import { useState } from 'react'
import { adminApi, FetchError } from '@/lib/api'
import type { AdminBrand } from '@/types/api'
import { FLabel, FInput } from './brandFormFields'
import { SafetyFields } from '../../_shared/SafetyFields'
import { SAFETY_BANNER, safetyFromBrand } from '@/lib/productSafetyForm'
import { isEuCountry, COUNTRIES } from '@/lib/euCountries'
import { useSafetyForm } from '@/hooks/useSafetyForm'

interface StammDraft {
  legalName: string
  addressStreet: string
  addressPostalCode: string
  addressCity: string
  addressCountry: string
  vatId: string
  taxNumber: string
}

export default function BrandStammdatenEditor({ brand, onSaved, onClose }: {
  brand: AdminBrand; onSaved: (updated: AdminBrand) => void; onClose: () => void
}) {
  const [stammDraft, setStammDraft]     = useState<StammDraft>({
    legalName: brand.legalName ?? '',
    addressStreet: brand.addressStreet ?? '',
    addressPostalCode: brand.addressPostalCode ?? '',
    addressCity: brand.addressCity ?? '',
    addressCountry: brand.addressCountry ?? 'DE',
    vatId: brand.vatId ?? '',
    taxNumber: brand.taxNumber ?? '',
  })
  const [savingStamm, setSavingStamm]   = useState(false)
  const [stammError, setStammError]     = useState<string | null>(null)
  const [confirmStamm, setConfirmStamm] = useState(false)
  const safety = useSafetyForm(safetyFromBrand(brand))

  async function save() {
    // Backend AdminBrandMasterDataDto: legalName + full address are @NotBlank
    const missing = [
      !stammDraft.legalName.trim() && 'Firmenbezeichnung',
      !stammDraft.addressStreet.trim() && 'Straße',
      !stammDraft.addressPostalCode.trim() && 'PLZ',
      !stammDraft.addressCity.trim() && 'Ort',
      !stammDraft.addressCountry.trim() && 'Land',
    ].filter(Boolean)
    if (missing.length > 0) {
      setStammError(`Pflichtfelder fehlen: ${missing.join(', ')}.`)
      setConfirmStamm(false)
      return
    }
    if (!safety.validate()) {
      setStammError(SAFETY_BANNER)
      setConfirmStamm(false)
      return
    }
    setSavingStamm(true)
    setStammError(null)
    try {
      const updated = await adminApi.brands.updateStammdaten(brand.id, {
        legalName: stammDraft.legalName.trim(),
        addressStreet: stammDraft.addressStreet.trim(),
        addressPostalCode: stammDraft.addressPostalCode.trim(),
        addressCity: stammDraft.addressCity.trim(),
        addressCountry: stammDraft.addressCountry.trim(),
        vatId: stammDraft.vatId.trim() || undefined,
        taxNumber: stammDraft.taxNumber.trim() || undefined,
        ...safety.patch(safetyFromBrand(brand)),
      })
      onSaved(updated)
    } catch (e) {
      setStammError(safety.applyServerError(e)
        ?? (e instanceof FetchError && e.status === 409 ? e.message : 'Speichern fehlgeschlagen — Änderungen wurden nicht übernommen.'))
      setConfirmStamm(false)
    } finally { setSavingStamm(false) }
  }

  return (
    <div className="space-y-3">
      <div>
        <FLabel>Firmenbezeichnung</FLabel>
        <FInput value={stammDraft.legalName} onChange={v => setStammDraft(d => ({ ...d, legalName: v }))} placeholder="z. B. Muster GmbH" />
      </div>
      <div>
        <FLabel>Straße und Hausnummer</FLabel>
        <FInput value={stammDraft.addressStreet} onChange={v => setStammDraft(d => ({ ...d, addressStreet: v }))} />
      </div>
      <div className="grid grid-cols-[100px_1fr] gap-2">
        <div>
          <FLabel>PLZ</FLabel>
          <FInput value={stammDraft.addressPostalCode} onChange={v => setStammDraft(d => ({ ...d, addressPostalCode: v }))} />
        </div>
        <div>
          <FLabel>Ort</FLabel>
          <FInput value={stammDraft.addressCity} onChange={v => setStammDraft(d => ({ ...d, addressCity: v }))} />
        </div>
      </div>
      <div>
        <FLabel>Land</FLabel>
        <select
          value={stammDraft.addressCountry}
          onChange={e => setStammDraft(d => ({ ...d, addressCountry: e.target.value }))}
          className="w-full text-[13px] border border-[#E8E8E8] bg-white rounded-lg px-3 py-2 focus:outline-none focus:border-[#370E4D]/40 focus:ring-2 focus:ring-[#370E4D]/8 transition-all duration-200"
          style={{ fontFamily: 'var(--font-league-spartan)' }}
        >
          {COUNTRIES.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <FLabel>USt-IdNr.</FLabel>
          <FInput value={stammDraft.vatId} onChange={v => setStammDraft(d => ({ ...d, vatId: v }))} placeholder="DE123456789" />
        </div>
        <div>
          <FLabel>Steuernummer</FLabel>
          <FInput value={stammDraft.taxNumber} onChange={v => setStammDraft(d => ({ ...d, taxNumber: v }))} />
        </div>
      </div>

      {/* Steuertyp — read-only, server-seitig aus dem Land abgeleitet (DE ⇒ Inland) */}
      <div>
        <FLabel>Steuertyp (abgeleitet aus Land)</FLabel>
        <span
          className="inline-block px-2.5 py-1 rounded-md text-[12px] font-semibold"
          style={{
            fontFamily: 'var(--font-league-spartan)',
            letterSpacing: '0.04em',
            background: stammDraft.addressCountry === 'DE' ? 'rgba(26,90,60,0.08)' : 'rgba(55,14,77,0.08)',
            color: stammDraft.addressCountry === 'DE' ? '#1A5A3C' : '#370E4D',
          }}
        >
          {stammDraft.addressCountry === 'DE' ? 'Inland · 19 % USt' : 'Ausland · Reverse Charge (§ 3a Abs. 2 UStG)'}
        </span>
        <p className="mt-1 text-[12px] text-[#6B6B6B]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
          Wird automatisch aus dem Land bestimmt — zum Ändern das Land anpassen.
        </p>
      </div>

      <div className="pt-2 border-t border-[#EBEBEB]">
        <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] font-medium mb-3" style={{ fontFamily: 'var(--font-league-spartan)' }}>
          Produktsicherheit (Standard der Marke)
        </p>
        <SafetyFields value={safety.value} onChange={safety.setValue} errors={safety.errors} showEu={!isEuCountry(stammDraft.addressCountry)} />
      </div>

      {stammError && (
        <p className="text-[12px] font-medium" style={{ fontFamily: 'var(--font-league-spartan)', color: '#8B1E3F' }}>
          {stammError}
        </p>
      )}

      {confirmStamm ? (
        <div className="p-3 border border-[#E8C870]/60 rounded-lg" style={{ background: '#FFFBF0' }}>
          <p className="text-[12px] text-[#7A5C1E] mb-2" style={{ fontFamily: 'var(--font-league-spartan)' }}>
            Sie ändern Stammdaten einer anderen Partei. Bitte bestätigen Sie diese Aktion.
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setConfirmStamm(false)}
              className="h-7 px-3 rounded-lg text-[12px] font-medium text-[#6B6B6B] border border-[#E8E8E8] hover:bg-[#F5F5F0] transition-all duration-200"
              style={{ fontFamily: 'var(--font-league-spartan)' }}
            >
              Abbrechen
            </button>
            <button
              onClick={() => save()}
              disabled={savingStamm}
              className="h-7 px-3 rounded-lg text-[12px] font-medium text-white transition-all duration-200 disabled:opacity-40"
              style={{ fontFamily: 'var(--font-league-spartan)', background: '#370E4D' }}
            >
              {savingStamm ? 'Speichert…' : 'Bestätigen & Speichern'}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-end gap-2">
          <button
            onClick={() => onClose()}
            className="h-7 px-3.5 rounded-lg text-[12px] font-medium text-[#6B6B6B] border border-[#E8E8E8] hover:bg-[#F5F5F0] transition-all duration-200"
            style={{ fontFamily: 'var(--font-league-spartan)' }}
          >
            Abbrechen
          </button>
          <button
            onClick={() => setConfirmStamm(true)}
            className="h-7 px-3.5 rounded-lg text-[12px] font-medium text-white transition-all duration-200"
            style={{ fontFamily: 'var(--font-league-spartan)', background: '#370E4D' }}
          >
            Speichern
          </button>
        </div>
      )}
    </div>
  )
}
