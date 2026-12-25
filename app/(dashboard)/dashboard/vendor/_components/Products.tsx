'use client'

import { useState, useEffect, Fragment } from 'react'
import { brandApi } from '@/lib/api/modules/brandApi'
import { FetchError } from '@/lib/api'
import { errorRemedies, productDeleteError, type ErrorRemedy } from '@/lib/api/errorCopy'
import type { AdminApiProduct, AdminApiVariant } from '@/types/api'
import {
  StatusBadge, SectionCard, EmptyState, Loader,
  TH, TD, TableRow, FilterBar, SearchInput, fmt, fmtEur,
} from '../../admin/_components/shared'
import { VPageHeader } from './vshared'
import { ChevronDown, ChevronUp, Edit2, Package, Plus, Trash2, X } from 'lucide-react'
import { isProductLive } from '@/lib/product'
import { isSoldOut, variantsToSellOut } from '@/lib/soldOut'
import { STATUS_FILTERS, matchesStatusFilter, BTN_PRIMARY } from './products/constants'
import CreateWizard from './products/CreateWizard'
import EditPanel from './products/EditPanel'
import VariantsPanel from './products/VariantsPanel'
import ShopSwitch from './products/ShopSwitch'
import RestockPanel from './products/RestockPanel'
import { shopState } from '@/lib/shopVisibility'
import { previewReleaseMs } from '@/lib/preview'
import type { ApiListing } from '@/types/api'

// Product management, split across app/(dashboard)/dashboard/vendor/_components/products/ —
// this file is now just the list view plus the small state machine that switches between it,
// the creation wizard, the edit panel and the variants panel. It was a single 2,420-line file
// (create wizard alone was 685 lines) until Sep 2026; see that folder for the module map:
//   constants.ts              — shared consts/types (colours, sizes, product types, wizard shape)
//   CreateWizard.tsx          — new-product wizard (StepIndicator, VariantCard, CreateWizard)
//   EditPanel.tsx             — edit an existing product's core fields
//   VariantsPanel.tsx         — add/remove variants + stock on an existing product
//   ImagesSection.tsx         — per-colourway product photo management
//   ListingsSection.tsx       — per-region pricing/listings
//   CompleteTheLookSection.tsx + LookPicker.tsx — "Vervollständige den Look" curation

type View = 'list' | 'create' | 'edit' | 'variants'

export default function Products() {
  const [products, setProducts] = useState<AdminApiProduct[]>([])
  const [loading, setLoading]   = useState(true)
  const [view, setView]         = useState<View>('list')
  const [selected, setSelected]     = useState<AdminApiProduct | null>(null)
  const [filter, setFilter]         = useState('ALL')
  const [search, setSearch]         = useState('')
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [deleting, setDeleting]     = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  // `remedies` comes from the backend error code, not from the message — it decides which ways
  // out are actually offered, so the UI never suggests a step the backend has already ruled out.
  const [deleteError, setDeleteError] =
    useState<{ id: string; message: string; remedies: ErrorRemedy[] } | null>(null)
  const [archiving, setArchiving] = useState<string | null>(null)
  const [clearingListings, setClearingListings] = useState<string | null>(null)
  // productId → Brutto-Preise der Listings (ProductResponseDto trägt keinen Preis;
  // Preise leben auf Listings — niemals € 0,00 anzeigen)
  const [priceMap, setPriceMap] = useState<Record<string, number[]>>({})
  // productId → its variants with stock — drives the "Ausverkauft" badge and quick action.
  const [variantMap, setVariantMap] = useState<Record<string, AdminApiVariant[]>>({})
  const [confirmSoldOut, setConfirmSoldOut] = useState<string | null>(null)
  const [sellingOut, setSellingOut] = useState<string | null>(null)
  const [soldOutError, setSoldOutError] = useState<string | null>(null)
  // productId → its listings — drives the "Im Shop" switch. Absent until (or unless) loaded.
  const [listingMap, setListingMap] = useState<Record<string, ApiListing[]>>({})
  const [restockId, setRestockId] = useState<string | null>(null)

  useEffect(() => {
    brandApi.products.getMy()
      .then(setProducts)
      .catch(() => setProducts([]))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (products.length === 0) return
    let alive = true
    Promise.all(products.map(p =>
      brandApi.listings.list(p.id)
        .then(ls => {
          if (alive) setListingMap(prev => ({ ...prev, [p.id]: ls }))
          return [p.id, ls.map(l => l.priceGross ?? l.price).filter((v): v is number => v != null && v > 0)] as const
        })
        .catch(() => [p.id, [] as number[]] as const)
    )).then(entries => { if (alive) setPriceMap(Object.fromEntries(entries)) })
    return () => { alive = false }
  }, [products])

  useEffect(() => {
    if (products.length === 0) return
    let alive = true
    Promise.all(products.map(p =>
      brandApi.variants.list(p.id)
        .then(vs => [p.id, vs] as const)
        .catch(() => [p.id, [] as AdminApiVariant[]] as const)
    )).then(entries => { if (alive) setVariantMap(Object.fromEntries(entries)) })
    return () => { alive = false }
  }, [products])

  // Marks every variant of a product as sold out (stock 0). Restocking happens per variant in
  // the "Varianten" view, where the stock steppers and "Wieder verfügbar" live.
  async function sellOutProduct(id: string) {
    setSellingOut(id)
    setSoldOutError(null)
    try {
      const variants = variantMap[id] ?? await brandApi.variants.list(id)
      for (const v of variantsToSellOut(variants)) {
        await brandApi.variants.update(id, v.id, { stockQuantity: 0 })
      }
      setVariantMap(prev => ({ ...prev, [id]: variants.map(v => ({ ...v, stockQuantity: 0 })) }))
      setConfirmSoldOut(null)
    } catch {
      setSoldOutError('Produkt konnte nicht als ausverkauft markiert werden.')
    } finally {
      setSellingOut(null)
    }
  }

  function PriceCell({ productId }: { productId: string }) {
    const prices = priceMap[productId]
    if (!prices) return <span className="text-[13px] text-[#767676]">…</span>
    const distinct = [...new Set(prices)]
    if (distinct.length === 0) {
      return (
        <span className="text-[12px] italic text-[#6B6B6B]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
          Kein Preis gesetzt
        </span>
      )
    }
    const min = Math.min(...distinct)
    return (
      <span className="font-semibold text-[#0A0A0A]">
        {distinct.length > 1 ? `ab ${fmtEur(min)}` : fmtEur(min)}
      </span>
    )
  }

  function reload() {
    setLoading(true)
    brandApi.products.getMy()
      .then(setProducts)
      .catch(() => setProducts([]))
      .finally(() => setLoading(false))
  }

  function deleteFailure(id: string, err: unknown) {
    if (!(err instanceof FetchError)) return { id, message: 'Produkt konnte nicht gelöscht werden.', remedies: [] }
    const known = productDeleteError(err.code, products.find(p => p.id === id)?.status)
    return { id, ...(known ?? { message: err.message, remedies: [] }) }
  }

  async function deleteProduct(id: string) {
    setDeleting(id)
    setDeleteError(null)
    try {
      await brandApi.products.delete(id)
      setProducts(prev => prev.filter(p => p.id !== id))
      setConfirmDelete(null)
    } catch (err) {
      // Branch on the stable `code`, never on the message — that text is English human copy and
      // is reworded over time. An error with no code, or one we don't recognise yet, simply
      // offers no remedy rather than guessing at one.
      setDeleteError(deleteFailure(id, err))
    } finally {
      setDeleting(null)
    }
  }

  // PRODUCT_HAS_LISTINGS is the one recoverable delete failure: clear the listings, then retry
  // the delete in the same click so the brand doesn't have to walk into the detail view.
  async function clearListingsAndRetryDelete(id: string) {
    setClearingListings(id)
    setDeleteError(null)
    try {
      const listings = await brandApi.listings.list(id)
      for (const l of listings) {
        await brandApi.listings.delete(id, String(l.id))
      }
      await brandApi.products.delete(id)
      setProducts(prev => prev.filter(p => p.id !== id))
      setConfirmDelete(null)
    } catch (err) {
      setDeleteError(deleteFailure(id, err))
    } finally {
      setClearingListings(null)
    }
  }

  async function archiveProduct(id: string) {
    setArchiving(id)
    try {
      const updated = await brandApi.products.update(id, { status: 'ARCHIVED' })
      setProducts(prev => prev.map(p => (p.id === id ? updated : p)))
      setDeleteError(null)
      setConfirmDelete(null)
    } catch (err) {
      setDeleteError({
        id,
        message: err instanceof FetchError ? err.message : 'Produkt konnte nicht archiviert werden.',
        remedies: err instanceof FetchError ? errorRemedies(err.code) : [],
      })
    } finally {
      setArchiving(null)
    }
  }

  const filtered = products.filter(p => {
    const q = search.toLowerCase()
    const matchSearch = !q || p.name.toLowerCase().includes(q) || p.category?.toLowerCase().includes(q)
    return matchesStatusFilter(filter, p.status) && matchSearch
  })

  if (loading) return <Loader />

  if (view === 'create') {
    return (
      <CreateWizard
        onBack={() => setView('list')}
        onCreated={(p) => {
          setProducts(prev => [p, ...prev])
          setSelected(p)
          setView('edit')
          // silent reload to pick up server-generated fields (SKU, etc.)
          brandApi.products.getMy().then(setProducts).catch(() => {})
        }}
      />
    )
  }

  if (view === 'edit' && selected) {
    return (
      <EditPanel
        product={selected}
        onBack={() => { setView('list'); setSelected(null) }}
        onSaved={(updated) => {
          setProducts(prev => prev.map(p => p.id === updated.id ? updated : p))
          setSelected(updated)
        }}
        onImagesChanged={(imageUrls) => {
          setProducts(prev => prev.map(p => p.id === selected.id ? { ...p, images: imageUrls } : p))
          setSelected(prev => prev ? { ...prev, images: imageUrls } : prev)
        }}
      />
    )
  }

  if (view === 'variants' && selected) {
    return (
      <VariantsPanel
        product={selected}
        // A new array re-reads stock and listings, which this view may have changed.
        onBack={() => { setView('list'); setSelected(null); setProducts(prev => [...prev]) }}
      />
    )
  }

  return (
    <div className="space-y-5">
      <VPageHeader
       
        title="Produkt"
        italicTitle="verwaltung."
        joined
        sub="Eigene Produkte erstellen, bearbeiten und Listings verwalten."
        actions={
          <button
            onClick={() => setView('create')}
            className={BTN_PRIMARY}
            style={{ background: '#370E4D', fontFamily: 'var(--font-league-spartan)' }}
          >
            <Plus className="w-3.5 h-3.5" /> Neues Produkt
          </button>
        }
      />

      {/* Filter + search */}
      <div className="flex flex-wrap items-center gap-3">
        <FilterBar options={STATUS_FILTERS} value={filter} onChange={setFilter} />
        <div className="w-56">
          <SearchInput value={search} onChange={setSearch} placeholder="Suche nach Produkten…" />
        </div>
      </div>

      <SectionCard title="Produkte" count={filtered.length}>
        {filtered.length === 0 ? (
          <EmptyState message={products.length === 0 ? 'Noch keine Produkte erstellt.' : 'Keine Produkte gefunden.'} />
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                <TH>Produkt</TH>
                <TH>Kategorie</TH>
                <TH>Preis</TH>
                <TH>Status</TH>
                <TH>Erstellt</TH>
                <TH>Aktionen</TH>
              </tr>
            </thead>
            <tbody>
              {filtered.map(p => (
                <Fragment key={p.id}>
                  <TableRow>
                    <TD>
                      <div className="flex items-center gap-3">
                        {p.images?.[0] ? (
                          <img
                            src={typeof p.images[0] === 'string' ? p.images[0] : (p.images[0] as { imageUrl?: string }).imageUrl}
                            alt="" className="w-8 h-10 object-cover rounded bg-[#F5F5F0] shrink-0" />
                        ) : (
                          <div className="w-8 h-10 bg-[#F5F5F0] rounded shrink-0 flex items-center justify-center">
                            <Package className="w-3.5 h-3.5 text-[#767676]" />
                          </div>
                        )}
                        <div>
                          <p className="font-semibold text-[#0A0A0A] text-[14px]" style={{ fontFamily: 'var(--font-league-spartan)' }}>{p.name}</p>
                          <p className="text-[12px] text-[#6B6B6B] font-mono mt-0.5">{p.sku ?? '—'}</p>
                        </div>
                      </div>
                    </TD>
                    <TD className="text-[#6B6B6B] capitalize">{p.category?.toLowerCase()}</TD>
                    <TD><PriceCell productId={p.id} /></TD>
                    <TD>
                      <div className="flex flex-col items-start gap-1">
                        <StatusBadge status={p.status} />
                        {isSoldOut(variantMap[p.id] ?? []) && (
                          <span className="text-[12px] uppercase tracking-[0.1em] font-medium text-[#8B1E3F]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                            Ausverkauft
                          </span>
                        )}
                        {/* Only a released, approved product can be taken in and out of the shop. */}
                        {isProductLive(p.status) && listingMap[p.id] && (
                          p.preview || (p.releaseDate && Date.now() < previewReleaseMs(p.releaseDate)) ? (
                            shopState(listingMap[p.id]) !== 'no-listing' && (
                              <span className="text-[12px] text-[#6B6B6B]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                                Coming Soon — im Shop sichtbar
                              </span>
                            )
                          ) : (
                            <ShopSwitch
                              productId={p.id}
                              listings={listingMap[p.id]}
                              onListingsChange={ls => setListingMap(prev => ({ ...prev, [p.id]: ls }))}
                            />
                          )
                        )}
                      </div>
                    </TD>
                    <TD className="text-[#6B6B6B]">{fmt(p.createdAt)}</TD>
                    <TD>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => { setSelected(p); setView('edit') }}
                          className="h-7 px-2.5 rounded-none border border-[#E8E8E8] text-[12px] text-[#6B6B6B] hover:border-[#370E4D]/40 hover:text-[#370E4D] transition-all duration-150 flex items-center gap-1"
                          style={{ fontFamily: 'var(--font-league-spartan)' }}
                        >
                          <Edit2 className="w-3 h-3" /> Bearbeiten
                        </button>
                        <button
                          onClick={() => { setSelected(p); setView('variants') }}
                          className="h-7 px-2.5 rounded-none border border-[#E8E8E8] text-[12px] text-[#6B6B6B] hover:border-[#370E4D]/40 hover:text-[#370E4D] transition-all duration-150"
                          style={{ fontFamily: 'var(--font-league-spartan)' }}
                        >
                          Varianten
                        </button>
                        {(variantMap[p.id]?.length ?? 0) > 0 && !isSoldOut(variantMap[p.id]) && (
                          confirmSoldOut === p.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => sellOutProduct(p.id)}
                                disabled={sellingOut === p.id}
                                className="h-7 px-2.5 rounded-none border border-[#8B1E3F]/40 bg-[#8B1E3F]/6 text-[12px] text-[#8B1E3F] transition-all duration-150"
                                style={{ fontFamily: 'var(--font-league-spartan)' }}
                              >
                                {sellingOut === p.id ? '…' : 'Ausverkauft setzen'}
                              </button>
                              <button
                                onClick={() => { setConfirmSoldOut(null); setSoldOutError(null) }}
                                className="h-7 w-7 rounded-none border border-[#E8E8E8] flex items-center justify-center text-[#6B6B6B] hover:text-[#6B6B6B]"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => { setConfirmSoldOut(p.id); setSoldOutError(null) }}
                              className="h-7 px-2.5 rounded-none border border-[#E8E8E8] text-[12px] text-[#6B6B6B] hover:border-[#8B1E3F]/40 hover:text-[#8B1E3F] transition-all duration-150"
                              style={{ fontFamily: 'var(--font-league-spartan)' }}
                            >
                              Ausverkauft
                            </button>
                          )
                        )}
                        {isSoldOut(variantMap[p.id] ?? []) && (
                          <button
                            onClick={() => setRestockId(restockId === p.id ? null : p.id)}
                            aria-expanded={restockId === p.id}
                            className="h-7 px-2.5 rounded-none bg-[#370E4D] text-[12px] text-white hover:bg-[#250838] transition-colors duration-200"
                            style={{ fontFamily: 'var(--font-league-spartan)' }}
                          >
                            Wieder auffüllen
                          </button>
                        )}
                        <button
                          onClick={() => setExpandedId(expandedId === p.id ? null : p.id)}
                          className="h-7 w-7 rounded-none border border-[#E8E8E8] flex items-center justify-center text-[#6B6B6B] hover:border-[#E8E8E8] hover:text-[#6B6B6B] transition-all duration-150"
                        >
                          {expandedId === p.id ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>
                        {soldOutError && confirmSoldOut === p.id && (
                          <p className="max-w-[240px] text-[12px] leading-snug text-[#8B1E3F]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                            {soldOutError}
                          </p>
                        )}
                        {confirmDelete === p.id ? (
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => deleteProduct(p.id)}
                                disabled={deleting === p.id}
                                className="h-7 px-2.5 rounded-none bg-[#8B1E3F]/6 border border-[#8B1E3F]/25 text-[12px] text-[#8B1E3F] hover:bg-[#8B1E3F]/6 transition-all duration-150"
                                style={{ fontFamily: 'var(--font-league-spartan)' }}
                              >
                                {deleting === p.id ? '…' : 'Löschen bestätigen'}
                              </button>
                              {deleteError?.id === p.id && deleteError.remedies.includes('delete-listings') && (
                                <button
                                  onClick={() => clearListingsAndRetryDelete(p.id)}
                                  disabled={clearingListings === p.id}
                                  className="h-7 px-2.5 rounded-none border border-[#E8E8E8] text-[12px] text-[#6B6B6B] hover:border-[#370E4D]/40 hover:text-[#370E4D] transition-all duration-150"
                                  style={{ fontFamily: 'var(--font-league-spartan)' }}
                                >
                                  {clearingListings === p.id ? '…' : 'Listings löschen & erneut versuchen'}
                                </button>
                              )}
                              {deleteError?.id === p.id && deleteError.remedies.includes('archive') && (
                                <button
                                  onClick={() => archiveProduct(p.id)}
                                  disabled={archiving === p.id}
                                  className="h-7 px-2.5 rounded-none border border-[#E8E8E8] text-[12px] text-[#6B6B6B] hover:border-[#370E4D]/40 hover:text-[#370E4D] transition-all duration-150"
                                  style={{ fontFamily: 'var(--font-league-spartan)' }}
                                >
                                  {archiving === p.id ? '…' : 'Stattdessen archivieren'}
                                </button>
                              )}
                              <button
                                onClick={() => { setConfirmDelete(null); setDeleteError(null) }}
                                className="h-7 w-7 rounded-none border border-[#E8E8E8] flex items-center justify-center text-[#6B6B6B] hover:text-[#6B6B6B]"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            {deleteError?.id === p.id && (
                              <p
                                className="max-w-[420px] text-[12px] leading-snug text-[#8B1E3F]"
                                style={{ fontFamily: 'var(--font-league-spartan)' }}
                              >
                                {deleteError.message}
                              </p>
                            )}
                          </div>
                        ) : (
                          <button
                            onClick={() => setConfirmDelete(p.id)}
                            className="h-7 w-7 rounded-none border border-[#E8E8E8] flex items-center justify-center text-[#767676] hover:border-[#8B1E3F]/25 hover:text-[#8B1E3F] hover:bg-[#8B1E3F]/6 transition-all duration-150"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </TD>
                  </TableRow>
                  {restockId === p.id && variantMap[p.id] && (
                    <tr className="bg-[#FAFAF8]">
                      <td colSpan={6} className="px-6 py-4 border-b border-[#F5F5F0]">
                        <RestockPanel
                          productId={p.id}
                          variants={variantMap[p.id]}
                          onVariantsChange={vs => setVariantMap(prev => ({ ...prev, [p.id]: vs }))}
                          onClose={() => setRestockId(null)}
                        />
                      </td>
                    </tr>
                  )}
                  {/* Expanded row */}
                  {expandedId === p.id && (
                    <tr className="bg-[#FAFAF8]">
                      <td colSpan={6} className="px-6 py-4 border-b border-[#F5F5F0]">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[13px]">
                          {[
                            { label: 'Beschreibung', value: p.description || '—' },
                            { label: 'Material', value: (p as AdminApiProduct & { material?: string }).material || '—' },
                            { label: 'Herkunft', value: (p as AdminApiProduct & { originCountry?: string }).originCountry || '—' },
                          ].map(({ label, value }) => (
                            <div key={label}>
                              <p className="text-[12px] uppercase tracking-[0.1em] text-[#6B6B6B] mb-0.5" style={{ fontFamily: 'var(--font-league-spartan)' }}>{label}</p>
                              <p className="text-[#2D2D2D]" style={{ fontFamily: 'var(--font-league-spartan)' }}>{value}</p>
                            </div>
                          ))}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        )}
      </SectionCard>

      {/* Summary bar */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-[#6B6B6B]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
        <span>{products.length} Produkte gesamt</span>
        <span>·</span>
        <span className="text-[#1A5A3C]">{products.filter(p => isProductLive(p.status)).length} genehmigt</span>
        <span>·</span>
        <span className="text-[#7A5C1E]">{products.filter(p => p.status === 'PENDING').length} ausstehend</span>
        <span>·</span>
        <span className="text-[#8B1E3F]">{products.filter(p => p.status === 'REJECTED').length} abgelehnt</span>
        <button onClick={reload} className="ml-auto text-[#370E4D] hover:underline">Aktualisieren</button>
      </div>
    </div>
  )
}
