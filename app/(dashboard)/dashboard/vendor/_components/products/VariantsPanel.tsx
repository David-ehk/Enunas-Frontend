'use client'

import { useState, useEffect, useRef } from 'react'
import { brandApi } from '@/lib/api/modules/brandApi'
import { FetchError } from '@/lib/api'
import { variantDeleteErrorMessage } from '@/lib/api/errorCopy'
import type { AdminApiProduct, AdminApiVariant } from '@/types/api'
import { batchAddMessage } from '@/lib/listingTemplate'
import { addVariants } from '@/lib/variantCreation'
import { SectionCard, EmptyState, Loader } from '../../../admin/_components/shared'
import { ChevronLeft, Trash2, Plus } from 'lucide-react'
import { COLORS, COLOR_LABELS, COLOR_SWATCHES, SIZES, BTN_PRIMARY } from './constants'
import { isSoldOut, variantsToSellOut, restockQuantity } from '@/lib/soldOut'

// Existing-product variant management — add/remove/adjust stock for a product that already
// exists. Distinct from VariantCard (CreateWizard.tsx), which edits variants before the product
// is created.
export default function VariantsPanel({
  product,
  onBack,
}: {
  product: AdminApiProduct
  onBack: () => void
}) {
  const [variants, setVariants]     = useState<AdminApiVariant[]>([])
  const [loading, setLoading]       = useState(true)
  const [batchColor, setBatchColor] = useState<string>('BLACK')
  const [batchSizes, setBatchSizes] = useState<string[]>([])
  const [batchStock, setBatchStock] = useState(1)
  const [batchWeight, setBatchWeight] = useState(250)
  const [adding, setAdding]         = useState(false)
  const [saving, setSaving]         = useState<string | null>(null)
  const [err, setErr]               = useState<string | null>(null)
  const [deleteErr, setDeleteErr]   = useState<{ variantId: string; message: string } | null>(null)
  // Stock each variant had before it was marked sold out, so "Wieder verfügbar" can put it back.
  const stockBeforeSoldOut = useRef<Record<string, number>>({})
  const [sellingOutAll, setSellingOutAll] = useState(false)

  useEffect(() => {
    brandApi.variants.list(product.id)
      .then(setVariants)
      .catch(() => setVariants([]))
      .finally(() => setLoading(false))
  }, [product.id])

  async function addVariant() {
    if (batchSizes.length === 0) { setErr('Mind. eine Größe wählen.'); return }
    setAdding(true); setErr(null)
    try {
      const r = await addVariants(product.id, variants, batchColor, batchSizes.map(size => ({ size, stockQuantity: batchStock, weightGrams: batchWeight })))
      const created = batchSizes.slice(0, r.created.length)
      setVariants(prev => [...prev, ...r.created])
      // Created sizes leave the selection so a retry does not create them twice.
      setBatchSizes(prev => prev.filter(s => !created.includes(s)))
      setErr(batchAddMessage({ created, withoutListing: r.withoutListing, createFailed: r.createFailed }))
    } catch { setErr('Variante konnte nicht hinzugefügt werden.') }
    finally { setAdding(false) }
  }

  async function updateStock(variantId: string, stockQuantity: number) {
    setSaving(variantId)
    try {
      const updated = await brandApi.variants.update(product.id, variantId, { stockQuantity })
      setVariants(prev => prev.map(v => v.id === variantId ? updated : v))
    } catch { /* silent */ }
    finally { setSaving(null) }
  }

  async function sellOut(v: AdminApiVariant) {
    stockBeforeSoldOut.current[v.id] = v.stockQuantity ?? 0
    await updateStock(v.id, 0)
  }

  async function restock(v: AdminApiVariant) {
    await updateStock(v.id, restockQuantity(stockBeforeSoldOut.current[v.id]))
  }

  async function sellOutAll() {
    setSellingOutAll(true)
    try {
      for (const v of variantsToSellOut(variants)) {
        stockBeforeSoldOut.current[v.id] = v.stockQuantity ?? 0
        const updated = await brandApi.variants.update(product.id, v.id, { stockQuantity: 0 })
        setVariants(prev => prev.map(x => x.id === v.id ? updated : x))
      }
    } catch { setErr('Nicht alle Varianten konnten auf ausverkauft gesetzt werden.') }
    finally { setSellingOutAll(false) }
  }

  async function removeVariant(variantId: string) {
    setDeleteErr(null)
    try {
      await brandApi.variants.delete(product.id, variantId)
      setVariants(prev => prev.filter(v => v.id !== variantId))
    } catch (e) {
      const answer = e instanceof FetchError ? e : undefined
      setDeleteErr({ variantId, message: variantDeleteErrorMessage(answer?.status, answer?.serverMessage) })
    }
  }

  const totalStock = variants.reduce((s, v) => s + (v.stockQuantity ?? 0), 0)
  const soldOut = isSoldOut(variants)

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <button onClick={onBack} className="flex items-center gap-1.5 text-[13px] text-[#6B6B6B] hover:text-[#370E4D] transition-colors" style={{ fontFamily: 'var(--font-league-spartan)' }}>
          <ChevronLeft className="w-3.5 h-3.5" /> Zurück
        </button>
        <div className="w-px h-4 bg-[#E8E8E8]" />
        <div className="flex items-center gap-2">
          {product.images?.[0] && (
            <img src={typeof product.images[0] === 'string' ? product.images[0] : (product.images[0] as { imageUrl?: string }).imageUrl} alt="" className="w-8 h-10 object-cover rounded bg-[#F5F5F0]" />
          )}
          <div>
            <p className="text-[14px] font-semibold text-[#0A0A0A]" style={{ fontFamily: 'var(--font-league-spartan)' }}>{product.name}</p>
            <p className="text-[12px] text-[#6B6B6B]">{variants.length} Varianten · {totalStock} Stk. gesamt</p>
          </div>
          {soldOut && (
            <span className="ml-1 px-2 py-0.5 border border-[#8B1E3F]/30 text-[12px] uppercase tracking-[0.1em] text-[#8B1E3F]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
              Ausverkauft
            </span>
          )}
        </div>
        {variants.length > 0 && !soldOut && (
          <button
            onClick={sellOutAll}
            disabled={sellingOutAll}
            className="ml-auto h-8 px-3 rounded-none border border-[#8B1E3F]/40 text-[12px] uppercase tracking-[0.1em] text-[#8B1E3F] hover:bg-[#8B1E3F]/6 transition-all duration-150 disabled:opacity-50"
            style={{ fontFamily: 'var(--font-league-spartan)' }}
          >
            {sellingOutAll ? '…' : 'Gesamtes Produkt als ausverkauft markieren'}
          </button>
        )}
      </div>

      <SectionCard title="Varianten">
        {loading ? <Loader /> : (
          <div className="p-5 space-y-3">
            {variants.length === 0 && <EmptyState message="Noch keine Varianten hinzugefügt." />}
            {variants.map(v => (
              <div key={v.id} className="flex flex-wrap items-center gap-3 p-3 bg-[#FAFAF8] rounded-none border border-[#E8E8E8]">
                <div className="flex-1 grid grid-cols-2 lg:grid-cols-4 gap-3 text-[13px]">
                  <div>
                    <p className="text-[12px] uppercase tracking-[0.1em] text-[#6B6B6B] mb-0.5" style={{ fontFamily: 'var(--font-league-spartan)' }}>Farbe</p>
                    <p className="font-medium text-[#2D2D2D] flex items-center gap-1.5" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                      {v.color && COLOR_SWATCHES[v.color] && (
                        <span className="w-3 h-3 shrink-0 border border-black/10" style={{ background: COLOR_SWATCHES[v.color] }} />
                      )}
                      {v.color ? (COLOR_LABELS[v.color] ?? v.color) : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[12px] uppercase tracking-[0.1em] text-[#6B6B6B] mb-0.5" style={{ fontFamily: 'var(--font-league-spartan)' }}>Größe</p>
                    <p className="font-medium text-[#2D2D2D]" style={{ fontFamily: 'var(--font-league-spartan)' }}>{v.size ?? '—'}</p>
                  </div>
                  <div>
                    <p className="text-[12px] uppercase tracking-[0.1em] text-[#6B6B6B] mb-0.5" style={{ fontFamily: 'var(--font-league-spartan)' }}>Bestand</p>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => updateStock(v.id, Math.max(0, (v.stockQuantity ?? 0) - 1))}
                        className="w-5 h-5 rounded border border-[#E8E8E8] flex items-center justify-center text-[#6B6B6B] hover:border-[#370E4D] hover:text-[#370E4D] transition-all"
                      >—</button>
                      <span className="text-[14px] font-semibold text-[#0A0A0A] tabular-nums w-6 text-center"
                        style={{ fontFamily: 'var(--font-league-spartan)', color: (v.stockQuantity ?? 0) === 0 ? '#8B1E3F' : (v.stockQuantity ?? 0) < 5 ? '#7A5C1E' : '#0A0A0A' }}>
                        {saving === v.id ? '…' : v.stockQuantity ?? 0}
                      </span>
                      <button
                        onClick={() => updateStock(v.id, (v.stockQuantity ?? 0) + 1)}
                        className="w-5 h-5 rounded border border-[#E8E8E8] flex items-center justify-center text-[#6B6B6B] hover:border-[#370E4D] hover:text-[#370E4D] transition-all"
                      >+</button>
                    </div>
                  </div>
                  <div>
                    <p className="text-[12px] uppercase tracking-[0.1em] text-[#6B6B6B] mb-0.5" style={{ fontFamily: 'var(--font-league-spartan)' }}>SKU</p>
                    <p className="font-mono text-[12px] text-[#6B6B6B]">{v.sku ?? '—'}</p>
                  </div>
                </div>
                {(v.stockQuantity ?? 0) > 0 ? (
                  <button
                    onClick={() => sellOut(v)}
                    className="h-7 px-2.5 rounded-none border border-[#E8E8E8] text-[12px] text-[#6B6B6B] hover:border-[#8B1E3F]/40 hover:text-[#8B1E3F] transition-all duration-150 shrink-0"
                    style={{ fontFamily: 'var(--font-league-spartan)' }}
                  >
                    Ausverkauft
                  </button>
                ) : (
                  <button
                    onClick={() => restock(v)}
                    className="h-7 px-2.5 rounded-none border border-[#8B1E3F]/30 text-[12px] text-[#8B1E3F] hover:border-[#370E4D]/40 hover:text-[#370E4D] transition-all duration-150 shrink-0"
                    style={{ fontFamily: 'var(--font-league-spartan)' }}
                  >
                    Wieder verfügbar
                  </button>
                )}
                <button
                  onClick={() => removeVariant(v.id)}
                  aria-label="Variante löschen"
                  className="w-7 h-7 rounded-none flex items-center justify-center text-[#767676] hover:text-[#8B1E3F] hover:bg-[#8B1E3F]/6 transition-all duration-150 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                {deleteErr?.variantId === v.id && (
                  <p role="alert" className="w-full text-[12px] text-[#8B1E3F]" style={{ fontFamily: 'var(--font-league-spartan)' }}>{deleteErr.message}</p>
                )}
              </div>
            ))}

            {/* Batch add */}
            <div className="pt-3 border-t border-[#F0F0EB] space-y-3">
              <p className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] font-medium"
                style={{ fontFamily: 'var(--font-league-spartan)' }}>
                Varianten hinzufügen
              </p>

              {/* Color */}
              <div className="flex flex-wrap gap-1.5">
                {COLORS.map(c => (
                  <button key={c} type="button" onClick={() => setBatchColor(c)}
                    className="flex items-center gap-1.5 px-2 py-1 border text-[12px] font-medium transition-all duration-150"
                    style={{
                      fontFamily: 'var(--font-league-spartan)',
                      background:  batchColor === c ? '#370E4D' : '#fff',
                      color:       batchColor === c ? '#fff'    : '#6B6B6B',
                      borderColor: batchColor === c ? '#370E4D' : '#E8E8E8',
                    }}>
                    <span className="w-2.5 h-2.5 shrink-0 border border-black/10"
                      style={{ background: COLOR_SWATCHES[c] }} />
                    {COLOR_LABELS[c]}
                  </button>
                ))}
              </div>

              {/* Sizes */}
              <div className="flex flex-wrap gap-1.5">
                {SIZES.map(s => {
                  const on = batchSizes.includes(s)
                  return (
                    <button key={s} type="button"
                      onClick={() => setBatchSizes(prev => on ? prev.filter(x => x !== s) : [...prev, s])}
                      className="w-11 py-1.5 border text-[13px] font-semibold transition-all duration-150"
                      style={{
                        fontFamily: 'var(--font-league-spartan)',
                        background:  on ? '#370E4D' : '#fff',
                        color:       on ? '#fff'    : '#6B6B6B',
                        borderColor: on ? '#370E4D' : '#E8E8E8',
                      }}>
                      {s}
                    </button>
                  )
                })}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <p className="text-[12px] uppercase tracking-[0.1em] text-[#6B6B6B] mb-1" style={{ fontFamily: 'var(--font-league-spartan)' }}>Bestand je Größe</p>
                  <input type="number" min={0} value={batchStock}
                    onChange={e => setBatchStock(Number(e.target.value))}
                    className="w-full text-[13px] border border-[#E8E8E8] bg-white rounded-none px-2.5 py-1.5 focus:outline-none focus:border-[#370E4D]/50"
                    style={{ fontFamily: 'var(--font-league-spartan)' }}
                  />
                </div>
                <div>
                  <p className="text-[12px] uppercase tracking-[0.1em] text-[#6B6B6B] mb-1" style={{ fontFamily: 'var(--font-league-spartan)' }}>Gewicht (g)</p>
                  <input type="number" min={0} value={batchWeight}
                    onChange={e => setBatchWeight(Number(e.target.value))}
                    className="w-full text-[13px] border border-[#E8E8E8] bg-white rounded-none px-2.5 py-1.5 focus:outline-none focus:border-[#370E4D]/50"
                    style={{ fontFamily: 'var(--font-league-spartan)' }}
                  />
                </div>
              </div>

              {err && <p className="text-[12px] text-[#8B1E3F]" style={{ fontFamily: 'var(--font-league-spartan)' }}>{err}</p>}

              <button
                onClick={addVariant}
                disabled={adding || batchSizes.length === 0}
                className={BTN_PRIMARY + ' disabled:opacity-40 disabled:cursor-not-allowed'}
                style={{ background: '#370E4D', fontFamily: 'var(--font-league-spartan)' }}
              >
                <Plus className="w-3.5 h-3.5" />
                {adding ? 'Hinzufügen…' : batchSizes.length > 0
                  ? `${batchSizes.length} Variante${batchSizes.length > 1 ? 'n' : ''} hinzufügen (${COLOR_LABELS[batchColor]})`
                  : 'Größen wählen'}
              </button>
            </div>
          </div>
        )}
      </SectionCard>
    </div>
  )
}
