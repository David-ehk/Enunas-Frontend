'use client'

import { useState, useEffect } from 'react'
import { FetchError } from '@/lib/api'
import { brandApi } from '@/lib/api/modules/brandApi'
import type { CreateListingDto, UpdateListingDto } from '@/lib/api/modules/brandApi'
import type { AdminApiProduct, AdminApiVariant, ApiListing, PriceInputMode } from '@/types/api'
import { SectionCard, Loader, fmtEur } from '../../../admin/_components/shared'
import { Plus, Trash2, Edit2, X } from 'lucide-react'
import { INPUT, LABEL, BTN_PRIMARY, BTN_GHOST, LISTING_REGIONS, PRICE_MODE_CONFIG } from './constants'
import PricePreview from './PricePreview'
import { saleUpdateValue } from '@/lib/productEdit'
import { listingPrices, NEW_LISTING_REGION } from '@/lib/listingTemplate'
import { readListingPrices } from '@/lib/euroInput'

export default function ListingsSection({ product }: { product: AdminApiProduct }) {
  const [listings, setListings]             = useState<ApiListing[]>([])
  const [variants, setVariants]             = useState<AdminApiVariant[]>([])
  const [loading, setLoading]               = useState(true)
  const [editingListing, setEditingListing] = useState<ApiListing | null>(null)
  const [variantSel, setVariantSel]         = useState<string>('')
  const [priceInputMode, setPriceInputMode] = useState<PriceInputMode>('GROSS')
  const [price, setPrice]                   = useState('')
  const [discountPrice, setDiscountPrice]   = useState('')
  const [saving, setSaving]                 = useState(false)
  const [deleting, setDeleting]             = useState<string | null>(null)
  const [err, setErr]                       = useState<string | null>(null)

  // Listings sind pro Variante (Backend: CreateListingDto.variantId @NotNull) —
  // Varianten werden für die Pflicht-Auswahl mitgeladen.
  useEffect(() => {
    Promise.all([
      brandApi.listings.list(product.id).catch(() => [] as ApiListing[]),
      brandApi.variants.list(product.id).catch(() => [] as AdminApiVariant[]),
    ]).then(([ls, vs]) => {
      setListings(ls)
      setVariants(vs)
    }).finally(() => setLoading(false))
  }, [product.id])

  const variantLabel = (v: AdminApiVariant) =>
    [v.color, v.size, v.sku ? `· ${v.sku}` : ''].filter(Boolean).join(' ')

  // One price per variant: a second one would leave it open which of them the customer pays.
  const freeVariants = variants.filter(v => !listings.some(l => String(l.variantId) === String(v.id)))
  const newVariantId = (freeVariants.find(v => String(v.id) === variantSel) ?? freeVariants[0])?.id
  const formRegion = editingListing ? editingListing.region : NEW_LISTING_REGION

  const typedPrices = readListingPrices(price, discountPrice)

  const { priceLabel, priceHint, discountLabel } = PRICE_MODE_CONFIG[priceInputMode]

  // A legacy listing without a stored net price can only be edited on GROSS; the toggle snaps back.
  function fillFrom(l: ApiListing, mode: PriceInputMode) {
    const stored = listingPrices(l, mode)
    setPriceInputMode(stored.priceInputMode)
    setPrice(String(stored.price))
    setDiscountPrice(stored.discountPrice != null ? String(stored.discountPrice) : '')
  }

  // User-triggered toggle — resets fields (intentional UX, prevents stale values). While editing,
  // an empty sale field would remove the sale on save, so show the stored figures on the new basis.
  function handleModeToggle(mode: PriceInputMode) {
    if (editingListing) {
      if (mode !== priceInputMode) fillFrom(editingListing, mode)
      return
    }
    setPriceInputMode(mode)
    setPrice('')
    setDiscountPrice('')
  }

  // Hydrate form from an existing listing — does NOT trigger field reset
  function startEdit(l: ApiListing) {
    setEditingListing(l)
    fillFrom(l, l.priceInputMode ?? 'GROSS')
    setErr(null)
  }

  function cancelEdit() {
    setEditingListing(null)
    setPriceInputMode('GROSS')
    setPrice('')
    setDiscountPrice('')
    setErr(null)
  }

  async function saveForm() {
    if (!typedPrices.ok) { setErr(typedPrices.error); return }
    const { price: p, discountPrice: dp } = typedPrices
    if (!editingListing && !newVariantId) {
      setErr('Variante wählen — Listings gelten pro Variante.')
      return
    }
    setSaving(true); setErr(null)
    try {
      if (editingListing) {
        const dto: UpdateListingDto = {
          price: p,
          priceInputMode,
          discountPrice: saleUpdateValue(dp),
        }
        const updated = await brandApi.listings.update(product.id, editingListing.id, dto)
        setListings(prev => prev.map(l => l.id === editingListing.id ? updated : l))
        cancelEdit()
      } else {
        const dto: CreateListingDto = {
          variantId: Number(newVariantId),
          price: p,
          priceInputMode,
          currency: 'EUR',
          region: NEW_LISTING_REGION,
          ...(dp !== null && { discountPrice: dp }),
        }
        const created = await brandApi.listings.create(product.id, dto)
        setListings(prev => [...prev, created])
        setPrice('')
        setDiscountPrice('')
      }
    } catch (e) {
      if (e instanceof FetchError && e.status === 409) setErr(e.message)
      else setErr(editingListing ? 'Aktualisieren fehlgeschlagen.' : 'Listing konnte nicht erstellt werden.')
    } finally { setSaving(false) }
  }

  async function deleteListing(listingId: string) {
    if (editingListing?.id === listingId) cancelEdit()
    setDeleting(listingId)
    try {
      await brandApi.listings.delete(product.id, listingId)
      setListings(prev => prev.filter(l => l.id !== listingId))
    } catch { /* silent */ }
    finally { setDeleting(null) }
  }

  return (
    <SectionCard title="Preisgestaltung">
      <div className="p-6 space-y-4">
        <p className="text-[13px] text-[#6B6B6B]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
          Lege den Verkaufspreis je Variante fest. Ohne ein aktives Listing ist das Produkt nicht kaufbar.
        </p>

        {loading ? <Loader /> : (
          <>
            {listings.length > 0 ? (
              <div className="space-y-2">
                {listings.map(l => (
                  <div key={l.id}
                    className="flex items-center justify-between px-4 py-3 rounded-none border transition-colors duration-150"
                    style={{
                      background: editingListing?.id === l.id ? 'rgba(55,14,77,0.04)' : '#FAFAF8',
                      borderColor: editingListing?.id === l.id ? 'rgba(55,14,77,0.2)' : '#E8E8E8',
                    }}
                  >
                    <div className="flex items-center gap-4">
                      <span className="text-[12px] font-medium text-[#6B6B6B] bg-[#F0F0EB] px-2.5 py-1 rounded-full"
                        style={{ fontFamily: 'var(--font-league-spartan)' }}>
                        {LISTING_REGIONS.find(r => r.id === l.region)?.label ?? l.region ?? 'Global'}
                      </span>
                      {(l.variantColor || l.variantSize || l.variantSku) && (
                        <span className="text-[12px] text-[#6B6B6B]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                          {[l.variantColor, l.variantSize].filter(Boolean).join(' / ')}
                          {l.variantSku && <span className="font-mono text-[12px] text-[#6B6B6B] ml-1.5">{l.variantSku}</span>}
                        </span>
                      )}
                      <div>
                        <div className="flex items-baseline gap-2">
                          <span className="text-[15px] font-semibold text-[#0A0A0A] tabular-nums"
                            style={{ fontFamily: 'var(--font-league-spartan)' }}>
                            {fmtEur(l.priceGross ?? l.price)}
                          </span>
                          {(l.discountPriceGross ?? l.discountPrice) != null && (
                            <span className="text-[13px] font-semibold text-[#1A5A3C] tabular-nums"
                              style={{ fontFamily: 'var(--font-league-spartan)' }}>
                              Sale: {fmtEur((l.discountPriceGross ?? l.discountPrice)!)}
                            </span>
                          )}
                        </div>
                        {/* Netto · USt · Brutto verbatim aus den API-Feldern — keine Client-Neuberechnung */}
                        {l.priceNet != null && l.priceVat != null && (
                          <p className="text-[12px] text-[#6B6B6B] tabular-nums mt-0.5" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                            Netto {fmtEur(l.priceNet)} + USt {fmtEur(l.priceVat)} = {fmtEur(l.priceGross ?? l.price)}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => editingListing?.id === l.id ? cancelEdit() : startEdit(l)}
                        className="w-7 h-7 rounded-none flex items-center justify-center transition-all duration-150"
                        style={{ color: editingListing?.id === l.id ? '#370E4D' : '#C0C0BC' }}
                        title="Bearbeiten"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => deleteListing(l.id)}
                        disabled={deleting === l.id}
                        className="w-7 h-7 rounded-none flex items-center justify-center text-[#767676] hover:text-[#8B1E3F] hover:bg-[#8B1E3F]/6 transition-all duration-150"
                        title="Löschen"
                      >
                        {deleting === l.id ? <span className="text-[12px]">…</span> : <Trash2 className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-4 text-center text-[13px] text-[#6B6B6B] border border-dashed border-[#E8E8E8] rounded-none"
                style={{ fontFamily: 'var(--font-league-spartan)' }}>
                Noch kein Listing — Produkt ist ohne Preis nicht kaufbar.
              </div>
            )}

            <div className="space-y-3 pt-3 border-t border-[#F0F0EB]">
              {editingListing && (
                <div className="flex items-center justify-between px-3 py-2 rounded-none bg-[rgba(55,14,77,0.05)] border border-[rgba(55,14,77,0.15)]">
                  <p className="text-[12px] text-[#370E4D]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                    Listing bearbeiten — {LISTING_REGIONS.find(r => r.id === editingListing.region)?.label ?? editingListing.region}
                  </p>
                  <button onClick={cancelEdit} className="text-[#370E4D]/60 hover:text-[#370E4D] transition-colors">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Eingabemodus-Toggle — explizite Wahl, Default GROSS, Reset nur bei User-Interaktion */}
              <div>
                <p className={LABEL} style={{ fontFamily: 'var(--font-league-spartan)' }}>Eingabemodus</p>
                <div className="inline-flex rounded-none border border-[#E8E8E8] overflow-hidden">
                  {(['GROSS', 'NET'] as PriceInputMode[]).map(mode => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => handleModeToggle(mode)}
                      className="h-8 px-4 text-[12px] font-medium transition-all duration-150"
                      style={{
                        fontFamily: 'var(--font-league-spartan)',
                        letterSpacing: '0.06em',
                        background: priceInputMode === mode ? '#370E4D' : '#fff',
                        color:      priceInputMode === mode ? '#fff'    : '#6B6B6B',
                      }}
                    >
                      {mode === 'GROSS' ? 'Brutto (inkl. MwSt.)' : 'Netto (exkl. MwSt.)'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Varianten-Auswahl — Pflicht beim Anlegen (Backend: variantId @NotNull) */}
              {!editingListing && (
                <div>
                  <p className={LABEL} style={{ fontFamily: 'var(--font-league-spartan)' }}>Variante *</p>
                  {variants.length === 0 ? (
                    <p className="text-[12px] text-[#8B1E3F]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                      Keine Varianten vorhanden — bitte zuerst im Bereich „Varianten &amp; Bestand“ anlegen.
                    </p>
                  ) : freeVariants.length === 0 ? (
                    <p className="text-[12px] text-[#6B6B6B]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                      Jede Variante hat schon einen Preis. Mit dem Stift kannst du ihn ändern.
                    </p>
                  ) : (
                    <select value={newVariantId} onChange={e => setVariantSel(e.target.value)}
                      className={INPUT} style={{ fontFamily: 'var(--font-league-spartan)' }}>
                      {freeVariants.map(v => <option key={v.id} value={String(v.id)}>{variantLabel(v)}</option>)}
                    </select>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <p className={LABEL} style={{ fontFamily: 'var(--font-league-spartan)' }}>Region</p>
                  <div className="h-10 flex items-center px-3.5 rounded-none border border-[#E8E8E8] bg-[#FAFAF8]">
                    <span className="text-[14px] text-[#6B6B6B]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                      {LISTING_REGIONS.find(r => r.id === formRegion)?.label ?? formRegion}
                    </span>
                  </div>
                </div>
                <div>
                  <label className={LABEL} style={{ fontFamily: 'var(--font-league-spartan)' }}>{priceLabel}</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    className={INPUT}
                    value={price}
                    onChange={e => setPrice(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && saveForm()}
                    placeholder="89,95"
                    style={{ fontFamily: 'var(--font-league-spartan)' }}
                  />
                  <p className="text-[12px] text-[#767676] mt-1 leading-snug" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                    {priceHint}
                  </p>
                </div>
                <div>
                  <label className={LABEL} style={{ fontFamily: 'var(--font-league-spartan)' }}>{discountLabel}</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    className={INPUT}
                    value={discountPrice}
                    onChange={e => setDiscountPrice(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && saveForm()}
                    placeholder="69,95"
                    style={{ fontFamily: 'var(--font-league-spartan)' }}
                  />
                </div>
              </div>

              <PricePreview prices={typedPrices} mode={priceInputMode} />

              <div className="flex gap-2">
                <button
                  onClick={saveForm}
                  disabled={saving || (!editingListing && !newVariantId)}
                  className={BTN_PRIMARY + ' flex-1 justify-center'}
                  style={{ background: '#370E4D', fontFamily: 'var(--font-league-spartan)' }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  {saving ? '…' : editingListing ? 'Aktualisieren' : 'Listing hinzufügen'}
                </button>
                {editingListing && (
                  <button onClick={cancelEdit} className={BTN_GHOST} style={{ fontFamily: 'var(--font-league-spartan)' }}>
                    Abbrechen
                  </button>
                )}
              </div>
            </div>
            {err && <p className="text-[12px] text-[#8B1E3F]" style={{ fontFamily: 'var(--font-league-spartan)' }}>{err}</p>}
          </>
        )}
      </div>
    </SectionCard>
  )
}

