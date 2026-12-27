'use client'

import { useEffect, useState } from 'react'
import { upsellSettingsApi, type UpsellSettings } from '@/lib/api/modules/upsellSettingsApi'

const FONT = { fontFamily: 'var(--font-league-spartan)' }

/** Above this the shop's "nur ausgewählte Kunden" stops being true. The admin may still go higher. */
const WARN_ABOVE = 50

/** Turns the post-purchase offer on or off and sets how many orders get one. */
export default function UpsellSwitch() {
  const [settings, setSettings] = useState<UpsellSettings | null>(null)
  const [chance, setChance] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    upsellSettingsApi.get()
      .then(s => {
        if (cancelled) return
        setSettings(s)
        setChance(String(s.chancePercent))
      })
      .catch(() => { if (!cancelled) setError('Status konnte nicht geladen werden. Bitte Seite neu laden.') })
    return () => { cancelled = true }
  }, [])

  const chancePercent = Number(chance)
  const chanceIsNew =
    Number.isInteger(chancePercent) && chancePercent >= 1 && chancePercent <= 100 &&
    chancePercent !== settings?.chancePercent

  const needsWarning = chancePercent > WARN_ABOVE && chancePercent <= 100

  async function save(next: UpsellSettings) {
    setSaving(true)
    setError(null)
    try {
      setSettings(await upsellSettingsApi.save(next))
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
        {settings && (
          <button
            type="button"
            role="switch"
            aria-checked={settings.enabled}
            aria-label="Angebot nach dem Kauf"
            disabled={saving}
            onClick={() => save({ ...settings, enabled: !settings.enabled })}
            className="flex shrink-0 items-center gap-2 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#370E4D]"
          >
            <span className={`relative block h-[18px] w-[32px] rounded-full transition-colors duration-200 ${settings.enabled ? 'bg-[#1A5A3C]' : 'bg-[#C0C0BC]'}`}>
              <span className={`absolute left-[2px] top-[2px] block h-[14px] w-[14px] rounded-full bg-white transition-transform duration-200 ease-out-expo motion-reduce:transition-none ${settings.enabled ? 'translate-x-[14px]' : ''}`} />
            </span>
            <span className="text-[12px] text-[#2D2D2D]" style={FONT}>
              {saving ? 'Speichert…' : settings.enabled ? 'An' : 'Aus'}
            </span>
          </button>
        )}
      </div>
      <p className="text-[12px] text-[#6B6B6B]" style={FONT}>
        Ein Teil der Kunden sieht nach einer bezahlten Bestellung kurz ein Produkt mit 10 % Rabatt. Den Rabatt trägt Enunas.
        Beim Ausschalten laufen bereits gezeigte Angebote noch bis zu ihrem Ende.
      </p>
      {settings && (
        <form
          className="mt-4 flex flex-wrap items-center gap-2 text-[12px] text-[#2D2D2D]"
          style={FONT}
          onSubmit={e => { e.preventDefault(); save({ ...settings, chancePercent }) }}
        >
          <label htmlFor="upsell-chance">Häufigkeit: etwa</label>
          <input
            id="upsell-chance"
            type="number"
            min={1}
            max={100}
            step={1}
            required
            aria-label="Häufigkeit in Prozent"
            value={chance}
            onChange={e => setChance(e.target.value)}
            className="w-[64px] border border-[#E8E8E8] bg-white px-2 py-1.5 text-right tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#370E4D]"
          />
          <span>von 100 bezahlten Bestellungen</span>
          <button
            type="submit"
            disabled={saving || !chanceIsNew}
            className="bg-[#370E4D] px-3 py-1.5 text-white transition-colors duration-200 hover:bg-[#4A1566] disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#370E4D]"
          >
            {needsWarning ? 'Trotzdem speichern' : 'Speichern'}
          </button>
          {needsWarning && (
            <p role="status" className="basis-full text-[#7A5C1E]">
              Über {WARN_ABOVE}: Der Shop sagt, dass nur ein Teil der Kunden das Angebot sieht. Je näher an 100, desto
              weniger stimmt das (Risiko: irreführende Werbung, § 5 UWG). Du entscheidest.
            </p>
          )}
        </form>
      )}
      {error && <p role="alert" className="mt-2 text-[12px] text-[#8B1E3F]" style={FONT}>{error}</p>}
    </div>
  )
}
