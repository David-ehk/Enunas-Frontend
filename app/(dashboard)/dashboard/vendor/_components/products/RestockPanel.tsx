'use client'

import { useState } from 'react'
import { brandApi } from '@/lib/api/modules/brandApi'
import type { AdminApiVariant } from '@/types/api'
import { restockUpdates } from '@/lib/shopVisibility'
import { LISTING_FAILED_MESSAGE } from '@/lib/listingTemplate'
import { addVariants } from '@/lib/variantCreation'
import { COLOR_LABELS, SIZES, BTN_PRIMARY, BTN_GHOST, LABEL } from './constants'

const FONT = { fontFamily: 'var(--font-league-spartan)' }
const FIELD = 'w-24 text-[12px] border border-[#E8E8E8] bg-white px-2.5 py-1.5 focus:outline-none focus:border-[#370E4D]/50'

/** Puts a sold-out product back in stock: a quantity per variant, or one for all of them. */
export default function RestockPanel({
  productId, variants, onVariantsChange, onClose,
}: {
  productId: string
  variants: AdminApiVariant[]
  onVariantsChange: (variants: AdminApiVariant[]) => void
  onClose: () => void
}) {
  const [quantities, setQuantities] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const updates = restockUpdates(quantities)

  function fillAll(value: string) {
    setQuantities(Object.fromEntries(variants.map(v => [v.id, value])))
  }

  async function save() {
    setSaving(true)
    setError(null)
    // Kept up to date per variant, so a failure halfway still shows what was saved.
    let current = variants
    try {
      for (const { id, stockQuantity } of updates) {
        await brandApi.variants.update(productId, id, { stockQuantity })
        current = current.map(v => (String(v.id) === id ? { ...v, stockQuantity } : v))
        onVariantsChange(current)
      }
      onClose()
    } catch {
      setError('Nicht alle Varianten konnten aufgefüllt werden. Bitte erneut versuchen.')
      setSaving(false)
    }
  }

  const colours = Array.from(new Set(variants.map(v => v.color).filter((c): c is string => !!c)))
  const [newColor, setNewColor] = useState('')
  const [newSize, setNewSize] = useState('')
  const [newQty, setNewQty] = useState('1')
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  const activeColor = newColor || colours[0] || ''
  const missingSizes = SIZES.filter(s => !variants.some(v => v.color === activeColor && v.size === s))

  async function addSize() {
    const qty = Number(newQty)
    if (!activeColor || !newSize || !Number.isInteger(qty) || qty < 1) return
    setAdding(true)
    setAddError(null)
    try {
      const r = await addVariants(productId, variants, activeColor, [{ size: newSize, stockQuantity: qty }])
      if (r.createFailed) { setAddError('Größe konnte nicht angelegt werden. Bitte erneut versuchen.'); return }
      onVariantsChange([...variants, ...r.created])
      setNewSize('')
      if (r.withoutListing.length > 0) setAddError(LISTING_FAILED_MESSAGE)
    } catch {
      setAddError('Größe konnte nicht angelegt werden. Bitte erneut versuchen.')
    } finally {
      setAdding(false)
    }
  }

  return (
    <div className="space-y-3">
      <div>
        <label className={LABEL} style={FONT} htmlFor={`restock-all-${productId}`}>Menge für alle Varianten</label>
        <input id={`restock-all-${productId}`} type="number" min={1} inputMode="numeric" className={FIELD} style={FONT}
          onChange={e => fillAll(e.target.value)} />
      </div>
      <div className="flex flex-wrap gap-4">
        {variants.map(v => {
          const name = `${v.color ? COLOR_LABELS[v.color] ?? v.color : '—'} / ${v.size ?? '—'}`
          return (
            <label key={v.id} className="block">
              <span className={LABEL} style={FONT}>{name}</span>
              <input type="number" min={1} inputMode="numeric" className={FIELD} style={FONT}
                value={quantities[v.id] ?? ''}
                onChange={e => setQuantities(q => ({ ...q, [v.id]: e.target.value }))} />
            </label>
          )
        })}
      </div>
      {colours.length > 0 && (
        <div className="space-y-2 border-t border-[#E8E8E8] pt-3">
          <p className={LABEL} style={FONT}>Neue Größe hinzufügen</p>
          <div className="flex flex-wrap items-end gap-4">
            <label className="block">
              <span className={LABEL} style={FONT}>Farbe</span>
              <select className={FIELD} style={FONT} value={activeColor}
                onChange={e => { setNewColor(e.target.value); setNewSize('') }}>
                {colours.map(c => <option key={c} value={c}>{COLOR_LABELS[c] ?? c}</option>)}
              </select>
            </label>
            <label className="block">
              <span className={LABEL} style={FONT}>Menge</span>
              <input type="number" min={1} inputMode="numeric" className={FIELD} style={FONT}
                value={newQty} onChange={e => setNewQty(e.target.value)} />
            </label>
          </div>
          {missingSizes.length === 0 ? (
            <p className="text-[11px] text-[#6B6B6B]" style={FONT}>Alle Größen sind bereits angelegt.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {missingSizes.map(s => (
                <button key={s} type="button" aria-pressed={newSize === s} onClick={() => setNewSize(s)}
                  className="w-11 py-1.5 border text-[12px] font-semibold transition-colors duration-200 ease-out-quart"
                  style={{ ...FONT, background: newSize === s ? '#370E4D' : '#fff', color: newSize === s ? '#fff' : '#6B6B6B', borderColor: newSize === s ? '#370E4D' : '#E8E8E8' }}>
                  {s}
                </button>
              ))}
            </div>
          )}
          {addError && <p role="alert" className="text-[11px] text-[#8B1E3F]" style={FONT}>{addError}</p>}
          <button type="button" onClick={addSize} disabled={adding || !newSize} className={BTN_GHOST} style={FONT}>
            {adding ? 'Legt an…' : 'Größe anlegen'}
          </button>
        </div>
      )}
      {error && <p role="alert" className="text-[11px] text-[#8B1E3F]" style={FONT}>{error}</p>}
      <div className="flex items-center gap-3">
        <button type="button" onClick={save} disabled={saving || updates.length === 0} className={BTN_PRIMARY} style={{ ...FONT, background: '#370E4D' }}>
          {saving ? 'Speichert…' : 'Bestand auffüllen'}
        </button>
        <button type="button" onClick={onClose} className={BTN_GHOST} style={FONT}>Abbrechen</button>
      </div>
    </div>
  )
}
