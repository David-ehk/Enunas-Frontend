'use client'

import { useEffect, useState } from 'react'
import { upsellSettingsApi } from '@/lib/api/modules/upsellSettingsApi'

const FONT = { fontFamily: 'var(--font-league-spartan)' }

/** Turns the post-purchase offer on or off for all customers. */
export default function UpsellSwitch() {
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    upsellSettingsApi.get()
      .then(s => { if (!cancelled) setEnabled(s.enabled) })
      .catch(() => { if (!cancelled) setError('Status konnte nicht geladen werden. Bitte Seite neu laden.') })
    return () => { cancelled = true }
  }, [])

  async function toggle() {
    setSaving(true)
    setError(null)
    try {
      setEnabled((await upsellSettingsApi.save({ enabled: !enabled })).enabled)
    } catch {
      setError('Änderung nicht gespeichert. Bitte erneut versuchen.')
    }
    setSaving(false)
  }

  return (
    <div className="rounded-xl p-5" style={{ background: 'white', border: '1px solid #E8E8E8' }}>
      <div className="flex items-center justify-between gap-4 mb-1">
        <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#0A0A0A]" style={FONT}>
          Angebot nach dem Kauf
        </p>
        {enabled !== null && (
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label="Angebot nach dem Kauf"
            disabled={saving}
            onClick={toggle}
            className="flex shrink-0 items-center gap-2 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#370E4D]"
          >
            <span className={`relative block h-[18px] w-[32px] rounded-full transition-colors duration-200 ${enabled ? 'bg-[#1A5A3C]' : 'bg-[#C0C0BC]'}`}>
              <span className={`absolute left-[2px] top-[2px] block h-[14px] w-[14px] rounded-full bg-white transition-transform duration-200 ease-out-expo motion-reduce:transition-none ${enabled ? 'translate-x-[14px]' : ''}`} />
            </span>
            <span className="text-[12px] text-[#2D2D2D]" style={FONT}>
              {saving ? 'Speichert…' : enabled ? 'An' : 'Aus'}
            </span>
          </button>
        )}
      </div>
      <p className="text-[12px] text-[#6B6B6B]" style={FONT}>
        Ein Teil der Kunden sieht nach einer bezahlten Bestellung kurz ein Produkt mit Rabatt. Den Rabatt trägt Enunas.
        Beim Ausschalten laufen bereits gezeigte Angebote noch bis zu ihrem Ende.
      </p>
      {error && <p role="alert" className="mt-2 text-[12px] text-[#8B1E3F]" style={FONT}>{error}</p>}
    </div>
  )
}
