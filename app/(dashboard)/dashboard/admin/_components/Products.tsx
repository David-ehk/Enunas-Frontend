'use client'

import React, { useState, useEffect, useMemo } from 'react'
import { adminApi, brandApi, FetchError } from '@/lib/api'
import { requiredTextPatch } from '@/lib/productEdit'
import SafetyIncomplete from './SafetyIncomplete'
import ProductSalesCell from './ProductSalesCell'
import { NOT_AVAILABLE } from './loadable'
import ProductStatusCell, { useBrandStatuses } from './ProductStatusCell'
import { SafetySection } from '../../_shared/SafetyFields'
import { SAFETY_BANNER, safetyFieldLabel } from '@/lib/productSafetyForm'
import { parseMissingSafety } from '@/lib/safetyServerErrors'
import { useSafetyForm } from '@/hooks/useSafetyForm'
import type { AdminApiProduct, ApiOrder, ApiProductImage, ApiProductVideo } from '@/types/api'
import { PageHeader, SectionCard, ActionDialog, EmptyState, Loader, FilterBar, SearchInput, SelectFilter, TH, TD, TableRow, fmt, fmtEur } from './shared'
import { Eye, EyeOff, Archive, ArchiveRestore, CheckCircle, XCircle, Flag, Pencil, RotateCcw, X, Download } from 'lucide-react'
import ImageDropzone from '@/components/ui/ImageDropzone'
import { MAX_PRODUCT_IMAGE_MB } from '@/lib/api/upload'
import { isProductLive } from '@/lib/product'
import { productStatusTab, type ProductStatusTab } from '@/lib/adminProductStatus'
import { ordersPageFull } from '@/lib/platformRevenue'
import { matchesProductSearch } from '@/lib/adminProductSearch'
import { adminProductCover } from '@/lib/adminProductCover'
import { adminProductSkus, adminProductPrice, adminProductSales, type AdminProductPrice } from '@/lib/adminProductColumns'

type Filter = 'all' | ProductStatusTab | 'ARCHIVED'
type Queue  = 'all' | 'moderation' | 'safety'

const ARCHIVED_STORAGE_KEY = 'enunas_admin_archived'

interface EditDraft {
  name: string
  description: string
  category: string
  gender: string
  material: string
  careInstructions: string
  collectionName: string
  originCountry: string
  inspirationStory: string | null
  catalogueCategory: string[]
}

const CATALOGUE_CATEGORIES = ['Streetwear', 'Cultural', 'Athleisure', 'Experimental', 'Star']

const CATALOGUE_COLORS: Record<string, { activeBg: string; activeText: string; idleBg: string; idleText: string; idleBorder: string }> = {
  Streetwear:   { activeBg: '#0F172A', activeText: '#fff', idleBg: '#F8FAFC', idleText: '#334155', idleBorder: '#CBD5E1' },
  Cultural:     { activeBg: '#7C2D12', activeText: '#fff', idleBg: '#FFF7ED', idleText: '#9A3412', idleBorder: '#FDBA74' },
  Athleisure:   { activeBg: '#14532D', activeText: '#fff', idleBg: '#F0FDF4', idleText: '#166534', idleBorder: '#86EFAC' },
  Experimental: { activeBg: '#4C1D95', activeText: '#fff', idleBg: '#F5F3FF', idleText: '#5B21B6', idleBorder: '#C4B5FD' },
  Star:         { activeBg: '#7A5C1E', activeText: '#fff', idleBg: '#FFFBEB', idleText: '#B45309', idleBorder: '#FCD34D' },
}

const GENDER_OPTIONS = [
  { value: '', label: '— Kein —' },
  { value: 'MEN', label: 'Herren' },
  { value: 'WOMEN', label: 'Damen' },
  { value: 'UNISEX', label: 'Unisex' },
]

function FLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[12px] uppercase tracking-[0.10em] text-[#6B6B6B] font-medium mb-1.5"
      style={{ fontFamily: 'var(--font-league-spartan)' }}>
      {children}
    </p>
  )
}
function FInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <input type="text" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
      className="w-full text-[13px] border border-[#E8E8E8] bg-white rounded-lg px-3 py-2 focus:outline-none focus:border-[#370E4D]/40 focus:ring-2 focus:ring-[#370E4D]/8 transition-all duration-200 placeholder:text-[#767676]"
      style={{ fontFamily: 'var(--font-league-spartan)' }} />
  )
}
function FTextarea({ value, onChange, rows = 3 }: { value: string; onChange: (v: string) => void; rows?: number }) {
  return (
    <textarea value={value} onChange={e => onChange(e.target.value)} rows={rows}
      className="w-full text-[13px] border border-[#E8E8E8] bg-white rounded-lg px-3 py-2 focus:outline-none focus:border-[#370E4D]/40 focus:ring-2 focus:ring-[#370E4D]/8 transition-all duration-200 resize-none"
      style={{ fontFamily: 'var(--font-league-spartan)' }} />
  )
}
function FSelect({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <select value={value} onChange={e => onChange(e.target.value)}
      className="w-full text-[13px] border border-[#E8E8E8] bg-white rounded-lg px-3 py-2 focus:outline-none focus:border-[#370E4D]/40 focus:ring-2 focus:ring-[#370E4D]/8 transition-all duration-200"
      style={{ fontFamily: 'var(--font-league-spartan)' }}>
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  )
}

function parseCatalogueCategory(raw: string | string[] | undefined, fallback: string[] | undefined): string[] {
  const values = Array.isArray(raw) ? raw : typeof raw === 'string' && raw ? [raw] : fallback ?? []
  // Normalize API values (e.g. 'STREETWEAR') to the display names used by the chip buttons
  return values.map(v => CATALOGUE_CATEGORIES.find(c => c.toUpperCase() === v.toUpperCase()) ?? v)
}

// ─── MediaEditor ────────────────────────────────────────────────────────────
// Reupload/replace uses the same presigned-S3 flow as the vendor product-image dropzone
// (POST /products/{id}/media/upload-url, storageKey-based registration — see brandApi.ts).
// NOTE: that endpoint is currently scoped to BRAND_PARTNER role and returns 403 for ADMIN
// tokens (verified live) — this UI is wired up and ready, but functionally blocked until the
// backend authorizes ADMIN on /products/{id}/media/upload-url and /products/{id}/media/images
// (or exposes admin-scoped equivalents). Errors surface inline via ImageDropzone's own
// error state, so this fails visibly rather than silently once that's the case.
function MediaEditor({ productId }: { productId: string }) {
  const [images, setImages]   = useState<ApiProductImage[]>([])
  const [loadingImgs, setLoadingImgs] = useState(true)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [uploadErr, setUploadErr] = useState<string | null>(null)
  const [videos, setVideos]   = useState<ApiProductVideo[]>([])

  useEffect(() => {
    brandApi.videos.list(productId).then(setVideos).catch(() => setVideos([]))
  }, [productId])

  async function removeVideo(id: string) {
    if (!window.confirm('Video wirklich löschen?')) return
    setUploadErr(null)
    try {
      await adminApi.products.deleteVideo(productId, id)
      setVideos(prev => prev.filter(v => v.id !== id))
    } catch {
      setUploadErr('Video konnte nicht gelöscht werden.')
    }
  }

  useEffect(() => {
    brandApi.images.list(productId)
      .then(setImages).catch(() => setImages([]))
      .finally(() => setLoadingImgs(false))
  }, [productId])

  async function registerUpload(key: string) {
    setUploadErr(null)
    try {
      const created = await brandApi.images.add(productId, key)
      setImages(prev => [...prev, created])
    } catch {
      setUploadErr('Bild konnte nicht gespeichert werden.')
    }
  }

  async function removeImage(id: string) {
    setDeleting(id)
    try {
      await brandApi.images.delete(productId, id)
      setImages(prev => prev.filter(i => i.id !== id))
    } catch { /* silent */ } finally { setDeleting(null) }
  }

  return (
    <div className="shrink-0 flex flex-col gap-2.5" style={{ width: 190 }}>
      <p className="text-[12px] uppercase tracking-[0.10em] text-[#6B6B6B] font-medium"
        style={{ fontFamily: 'var(--font-league-spartan)' }}>
        Bilder & Videos
      </p>

      {/* existing images */}
      {loadingImgs
        ? <div className="h-16 flex items-center justify-center"><div className="w-4 h-4 rounded-full border-2 border-[#E8E8E8] border-t-[#370E4D] animate-spin" /></div>
        : images.length > 0 && (
            <div className="grid grid-cols-2 gap-1.5">
              {images.map(img => (
                <div key={img.id} className="relative group rounded-lg overflow-hidden bg-[#F0F0EB]" style={{ aspectRatio: '3/4' }}>
                  <img src={img.imageUrl} alt={img.altText ?? ''} className="w-full h-full object-cover" />
                  <div className="absolute top-1 right-1 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-150">
                    {/* Bucket isn't CORS-enabled for reads, so a forced blob-download isn't
                        possible from here — this opens the original in a new tab, where the
                        browser's own image viewer / right-click "Save as" downloads it. */}
                    <a
                      href={img.imageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Bild in neuem Tab öffnen zum Herunterladen"
                      className="w-5 h-5 rounded-full flex items-center justify-center"
                      style={{ background: 'rgba(0,0,0,0.65)' }}
                    >
                      <Download className="w-3 h-3 text-white" />
                    </a>
                    <button
                      onClick={() => removeImage(img.id)}
                      disabled={deleting === img.id}
                      title="Bild löschen"
                      className="w-5 h-5 rounded-full flex items-center justify-center disabled:opacity-40"
                      style={{ background: 'rgba(0,0,0,0.65)' }}
                    >
                      <X className="w-3 h-3 text-white" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
      }

      {videos.map(v => (
        <div key={v.id} className="space-y-1">
          <video src={v.videoUrl} poster={v.thumbnailUrl ?? undefined} controls playsInline preload="none"
            className="w-full rounded-lg object-contain bg-[#F0F0EB]" style={{ aspectRatio: '3/4' }} />
          <button type="button" onClick={() => removeVideo(v.id)}
            className="text-[12px] text-[#8B1E3F] underline" style={{ fontFamily: 'var(--font-league-spartan)' }}>
            Video löschen
          </button>
        </div>
      ))}

      <ImageDropzone
        label={images.length > 0 ? 'Bild ersetzen' : 'Bild hochladen'}
        hideLabel
        hint={`JPG, PNG, WebP · max. ${MAX_PRODUCT_IMAGE_MB} MB je Bild`}
        maxSizeMB={MAX_PRODUCT_IMAGE_MB}
        aspect="aspect-[3/4]"
        getUploadUrl={(contentType, contentLength) => brandApi.images.getUploadUrl(productId, contentType, contentLength)}
        onUploaded={registerUpload}
      />
      {uploadErr && <p className="text-[12px] text-[#8B1E3F]" style={{ fontFamily: 'var(--font-league-spartan)' }}>{uploadErr}</p>}
    </div>
  )
}

function QueueTab({
  active, onClick, children, className = '', shadow = false,
  activeColors = { background: '#fff', color: '#370E4D', border: '#E8E8E8' },
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
  className?: string
  shadow?: boolean
  activeColors?: { background: string; color: string; border: string }
}) {
  return (
    <button
      onClick={onClick}
      className={`px-3.5 py-1.5 rounded-lg text-[12px] font-medium transition-all duration-200 ${className}`}
      style={{
        fontFamily: 'var(--font-league-spartan)',
        letterSpacing: '0.03em',
        background: active ? activeColors.background : 'transparent',
        color: active ? activeColors.color : '#6B6B6B',
        boxShadow: active && shadow ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
        border: active ? `1px solid ${activeColors.border}` : '1px solid transparent',
      }}
    >
      {children}
    </button>
  )
}

export default function Products({ orders }: { orders: ApiOrder[] | null }) {
  const [products, setProducts] = useState<AdminApiProduct[]>([])
  const [loading, setLoading]   = useState(true)
  const brandStatuses = useBrandStatuses()
  const [prices, setPrices]     = useState<Map<string, AdminProductPrice | null>>(new Map())
  const [loadFailed, setLoadFailed] = useState(false)
  const [filter, setFilter]     = useState<Filter>('all')
  const [queue, setQueue]       = useState<Queue>('all')
  const [search, setSearch]     = useState('')
  const [acting, setActing]     = useState<string | null>(null)
  const [confirmArchive, setConfirmArchive] = useState<string | null>(null)
  const [confirmHide, setConfirmHide] = useState<AdminApiProduct | null>(null)
  const [actionErr, setActionErr] = useState<{ id: string; msg: string } | null>(null)
  // Admin-side archive. The backend has no archive state, and DELETE /admin/products/{id}
  // returns 409 "Data integrity violation" for any product that ever had a listing, variant
  // or order line — i.e. effectively all of them. So "archived" is a local id set: archived
  // products are filtered out of every tab except "Archiviert" and can be restored from there.
  // Per-browser only — same stopgap tradeoff as the wishlist/save-lists localStorage lists.
  // Hydrated in the initializer (not an effect) so the first persist can't race a late load
  // and wipe the stored value.
  const [archivedIds, setArchivedIds] = useState<Set<string>>(() => {
    if (typeof window === 'undefined') return new Set()
    try {
      const raw = localStorage.getItem(ARCHIVED_STORAGE_KEY)
      return raw ? new Set<string>(JSON.parse(raw)) : new Set()
    } catch {
      return new Set()
    }
  })
  const [editing, setEditing]   = useState<string | null>(null)
  const [draft, setDraft]       = useState<EditDraft | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const safety = useSafetyForm()
  const [rejectingId, setRejectingId]   = useState<string | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [brandFilter, setBrandFilter]   = useState<string>('all')
  const [catFilter, setCatFilter]       = useState<string>('all')
  const [sortBy, setSortBy]             = useState<string>('newest')

  useEffect(() => {
    adminApi.products.getAll().then(setProducts).catch(() => setLoadFailed(true)).finally(() => setLoading(false))
  }, [])

  // The admin product list carries no price, so it is read from each product's listings.
  // A failed lookup stays absent and renders as "—".
  useEffect(() => {
    for (const p of products) {
      const id = String(p.id)
      brandApi.listings.list(id)
        .then(listings => setPrices(prev => new Map(prev).set(id, adminProductPrice(listings))))
        .catch(() => {})
    }
  }, [products])

  // Persist the local archive set. The mount run writes back the value the initializer just
  // read (a no-op), so there's no race to guard against.
  useEffect(() => {
    try {
      localStorage.setItem(ARCHIVED_STORAGE_KEY, JSON.stringify([...archivedIds]))
    } catch {
      // storage full/unavailable — archive still works this session, just won't persist
    }
  }, [archivedIds])

  const pending = products.filter(p => p.status === 'PENDING' && !archivedIds.has(p.id)).length

  const uniqueBrands = useMemo(() =>
    [...new Set(products.map(p => p.brandName))].filter(Boolean).sort()
  , [products])

  const salesMap = useMemo(() => orders && !ordersPageFull(orders) ? adminProductSales(orders, products) : null, [orders, products])

  const visible = useMemo(() => {
    const result = products.filter(p => {
      if (!matchesProductSearch(p, search)) return false
      const isArch = archivedIds.has(p.id)
      // "Archiviert" is the only view that shows archived products; every other tab hides them.
      if (queue === 'moderation') return !isArch && p.status === 'PENDING'
      if (filter === 'ARCHIVED') return isArch
      if (isArch) return false
      if (filter !== 'all' && productStatusTab(p.status) !== filter) return false
      if (brandFilter !== 'all' && p.brandName !== brandFilter) return false
      if (catFilter !== 'all') {
        const cats = parseCatalogueCategory(p.catalogueCategory, p.catalogue)
        if (!cats.map(c => c.toUpperCase()).includes(catFilter.toUpperCase())) return false
      }
      return true
    })
    return [...result].sort((a, b) => {
      if (sortBy === 'oldest')     return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      if (sortBy === 'price_desc') return (prices.get(String(b.id))?.amount ?? 0) - (prices.get(String(a.id))?.amount ?? 0)
      if (sortBy === 'price_asc')  return (prices.get(String(a.id))?.amount ?? 0) - (prices.get(String(b.id))?.amount ?? 0)
      if (sortBy === 'name')       return a.name.localeCompare(b.name, 'de')
      if (sortBy === 'sales_desc') return (salesMap?.get(String(b.id))?.count ?? 0) - (salesMap?.get(String(a.id))?.count ?? 0)
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    })
  }, [products, search, filter, queue, brandFilter, catFilter, sortBy, archivedIds, salesMap, prices])

  async function act(id: string, action: 'approve' | 'hide') {
    setActing(id)
    setActionErr(null)
    try {
      await adminApi.products[action](id)
      const nextStatus = action === 'approve' ? 'APPROVED' : 'HIDDEN'
      setProducts(prev => prev.map(p => p.id === id ? { ...p, status: nextStatus } : p))
    } catch (e) {
      const missing = action === 'approve' && e instanceof FetchError && e.status === 409
        ? parseMissingSafety(e.serverMessage ?? e.message)
        : []
      setActionErr({
        id,
        msg: missing.length > 0
          ? `Produktsicherheitsangaben unvollständig: ${missing.map(f => safetyFieldLabel(f)).join(', ')}`
          : e instanceof Error ? e.message : 'Aktion fehlgeschlagen.',
      })
    } finally { setActing(null) }
  }

  async function rejectProduct(id: string, reason: string) {
    setActing(id)
    setActionErr(null)
    try {
      await adminApi.products.reject(id, reason || undefined)
      setProducts(prev => prev.map(p => p.id === id ? { ...p, status: 'REJECTED' } : p))
      setRejectingId(null)
      setRejectReason('')
    } catch (e) {
      setActionErr({ id, msg: e instanceof Error ? e.message : 'Ablehnen fehlgeschlagen.' })
    } finally { setActing(null) }
  }

  // Archive / restore are local only (see the archivedIds note). No API call, so no failure
  // mode — a live product must be hidden first, which is enforced in the actions column.
  function archive(id: string) {
    setArchivedIds(prev => new Set(prev).add(id))
    setConfirmArchive(null)
    setActionErr(null)
  }

  function unarchive(id: string) {
    setArchivedIds(prev => {
      const next = new Set(prev)
      next.delete(id)
      return next
    })
  }

  function startEdit(p: AdminApiProduct) {
    setEditing(p.id)
    safety.reset()
    setDraft({
      name: p.name ?? '',
      description: p.description ?? '',
      category: p.category ?? '',
      gender: p.gender ?? '',
      material: p.material ?? p.details?.material ?? '',
      careInstructions: p.careInstructions ?? '',
      collectionName: p.collectionName ?? '',
      originCountry: p.originCountry ?? p.details?.origin ?? '',
      inspirationStory: p.inspirationStory || null,
      catalogueCategory: parseCatalogueCategory(p.catalogueCategory, p.catalogue),
    })
  }

  function setField<K extends keyof EditDraft>(key: K, value: EditDraft[K]) {
    setDraft(d => d ? { ...d, [key]: value } : d)
  }

  async function saveEdit(p: AdminApiProduct) {
    if (!draft) return
    if (!safety.validate()) { setSaveError(SAFETY_BANNER); return }
    const text = requiredTextPatch(draft, {
      description: p.description,
      material: p.material ?? p.details?.material,
      careInstructions: p.careInstructions,
      originCountry: p.originCountry ?? p.details?.origin,
    })
    const emptied = draft.name.trim() ? text.emptied : ['Name', ...text.emptied]
    if (emptied.length) { setSaveError(`Darf nicht leer sein: ${emptied.join(', ')}.`); return }
    setActing(p.id)
    setSaveError(null)
    try {
      // Backend UpdateProductDto: no status/price (status via approve/hide, prices on listings),
      // variants are BRAND_PARTNER-only — only these fields are actually persisted.
      const updated = await adminApi.products.update(p.id, {
        name: draft.name,
        category: draft.category,
        gender: draft.gender,
        ...text.patch,
        collectionName: draft.collectionName,
        // null would mean "keep" to the backend, only an empty text removes the story.
        inspirationStory: draft.inspirationStory ?? '',
        catalogueCategory: draft.catalogueCategory.map(c => c.toUpperCase()),
        ...safety.patch(),
      })
      setProducts(prev => prev.map(pr => pr.id === p.id
        ? { ...pr, ...updated } as AdminApiProduct
        : pr
      ))
      setEditing(null)
      setDraft(null)
    } catch (e) {
      setSaveError(safety.applyServerError(e) ?? 'Speichern fehlgeschlagen — Änderungen wurden nicht übernommen.')
    } finally { setActing(null) }
  }

  // Counts exclude archived products — they live under their own tab now.
  const liveProducts = products.filter(p => !archivedIds.has(p.id))
  const counted = (label: string, count: number) => loadFailed ? label : `${label} (${count})`
  const inTab = (tab: ProductStatusTab) => liveProducts.filter(p => productStatusTab(p.status) === tab).length
  const STATUS_FILTERS: { id: Filter; label: string }[] = [
    { id: 'all',         label: 'Alle' },
    { id: 'PENDING',     label: counted('Ausstehend', pending) },
    { id: 'APPROVED',    label: counted('Genehmigt', inTab('APPROVED')) },
    { id: 'REJECTED',    label: counted('Abgelehnt', inTab('REJECTED')) },
    { id: 'SUSPENDED',   label: counted('Gesperrt', inTab('SUSPENDED')) },
    { id: 'DEACTIVATED', label: counted('Deaktiviert', inTab('DEACTIVATED')) },
    { id: 'ARCHIVED',    label: counted('Archiviert', archivedIds.size) },
  ]

  const header = (
    <PageHeader
     
      joined title="Produkt"
      italicTitle="katalog."
    />
  )

  const queueTabs = (
    <div
      className="flex items-center gap-0.5 max-w-full overflow-x-auto border border-[#E8E8E8] p-1 [&>button]:shrink-0 [&>button]:whitespace-nowrap"
      style={{ background: '#F5F5F0' }}
    >
      <QueueTab active={queue === 'all'} onClick={() => setQueue('all')} shadow>
        Alle Produkte
      </QueueTab>
      <QueueTab
        active={queue === 'moderation'}
        onClick={() => setQueue('moderation')}
        activeColors={{ background: '#F3EEE3', color: '#7A5C1E', border: '#DDD2BB' }}
        shadow
        className="flex items-center gap-1.5"
      >
        <Flag className="w-3 h-3" />
        Moderation Queue {pending > 0 && `(${pending})`}
      </QueueTab>
      <QueueTab active={queue === 'safety'} onClick={() => setQueue('safety')}>
        Produktsicherheit unvollständig
      </QueueTab>
    </div>
  )

  if (queue === 'safety') {
    return (
      <div className="space-y-5">
        {header}
        <div className="flex items-center gap-3 flex-wrap">{queueTabs}</div>
        <SafetyIncomplete />
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {header}

      <div className="flex items-center gap-3 flex-wrap">
        {queueTabs}

        {queue === 'all' && (
          <FilterBar options={STATUS_FILTERS} value={filter} onChange={v => setFilter(v as Filter)} />
        )}

        <SelectFilter
          value={brandFilter}
          onChange={setBrandFilter}
          options={[
            { value: 'all', label: 'Alle Marken' },
            ...uniqueBrands.map(b => ({ value: b, label: b })),
          ]}
        />
        <SelectFilter
          value={catFilter}
          onChange={setCatFilter}
          options={[
            { value: 'all', label: 'Alle Kategorien' },
            ...CATALOGUE_CATEGORIES.map(c => ({ value: c, label: c })),
          ]}
        />
        <SelectFilter
          value={sortBy}
          onChange={setSortBy}
          options={[
            { value: 'newest',     label: 'Neueste zuerst' },
            { value: 'oldest',     label: 'Älteste zuerst' },
            { value: 'price_desc', label: 'Preis ↓' },
            { value: 'price_asc',  label: 'Preis ↑' },
            { value: 'name',       label: 'Name A–Z' },
            { value: 'sales_desc', label: salesMap ? 'Meistverkauft' : `Meistverkauft (${NOT_AVAILABLE})`, disabled: !salesMap },
          ]}
        />
        <div className="flex-1 min-w-[160px] max-w-xs">
          <SearchInput value={search} onChange={setSearch} placeholder="Produkt, Marke oder SKU…" />
        </div>
      </div>

      <SectionCard
        title={queue === 'moderation' ? 'Moderation Queue' : filter === 'ARCHIVED' ? 'Archivierte Produkte' : 'Produkte'}
        count={loadFailed ? undefined : visible.length}
      >
        {loading ? <Loader /> : loadFailed ? <EmptyState message="Produkte konnten nicht geladen werden." /> : visible.length === 0 ? (
          <EmptyState message={filter === 'ARCHIVED' ? 'Keine archivierten Produkte.' : 'Keine Produkte gefunden.'} />
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                <TH>Produkt</TH>
                <TH>Marke</TH>
                <TH>SKU</TH>
                <TH>Preis</TH>
                <TH>Kategorie</TH>
                <TH>Status</TH>
                <TH>Verkäufe</TH>
                <TH>Erstellt</TH>
                <TH>Aktionen</TH>
              </tr>
            </thead>
            <tbody>
              {visible.map(p => {
                const isArch = archivedIds.has(p.id)
                const cover = adminProductCover(p.images)
                const price = prices.get(String(p.id))
                const skus = adminProductSkus(p)
                return (
                <React.Fragment key={p.id}>
                  <TableRow>
                    <TD>
                      <div className="flex items-center gap-2.5">
                        {cover && (
                          <img src={cover} alt="" className="w-8 h-10 object-cover rounded-lg bg-[#F5F5F0] shrink-0" />
                        )}
                        <span className="font-medium text-[#0A0A0A]">{p.name}</span>
                      </div>
                    </TD>
                    <TD className="text-[#6B6B6B]">{p.brandName}</TD>
                    <TD className="font-mono text-[12px] text-[#6B6B6B]">
                      {skus.length > 0 ? skus.map(sku => <div key={sku}>{sku}</div>) : '—'}
                    </TD>
                    <TD className="font-medium text-[#0A0A0A] whitespace-nowrap">
                      {price ? (
                        <>
                          {price.varies && 'ab '}{fmtEur(price.amount)}
                          {price.originalAmount != null && (
                            <span className="block text-[12px] font-normal text-[#6B6B6B] line-through">{fmtEur(price.originalAmount)}</span>
                          )}
                        </>
                      ) : '—'}
                    </TD>
                    <TD className="text-[#6B6B6B] capitalize">{p.category}</TD>
                    <ProductStatusCell product={p} brandStatuses={brandStatuses} />
                    <ProductSalesCell product={p} sales={salesMap} />
                    <TD className="text-[#6B6B6B]">{fmt(p.createdAt)}</TD>
                    <TD>
                      <div className="flex items-center gap-1">
                        {/* Edit */}
                        <button
                          onClick={() => {
                            if (editing === p.id) { setEditing(null); setDraft(null) }
                            else startEdit(p)
                          }}
                          className={`p-1.5 rounded-lg transition-all duration-200 ${editing === p.id ? 'text-[#370E4D] bg-[#F0EBF4]' : 'text-[#6B6B6B] hover:bg-[#F5F5F0] hover:text-[#370E4D]'}`}
                          title="Bearbeiten"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {/* Approve / Reject */}
                        {!isArch && p.status === 'PENDING' && (
                          <>
                            <button
                              onClick={() => act(p.id, 'approve')} disabled={acting === p.id}
                              className="p-1.5 rounded-lg text-[#1A5A3C] hover:bg-[#1A5A3C]/6 transition-all duration-200 disabled:opacity-40"
                              title="Genehmigen"
                            >
                              <CheckCircle className="w-4 h-4" />
                            </button>
                            {rejectingId !== p.id ? (
                              <button
                                onClick={() => { setRejectingId(p.id); setRejectReason('') }}
                                disabled={acting === p.id}
                                className="p-1.5 rounded-lg text-[#8B1E3F] hover:bg-[#8B1E3F]/6 transition-all duration-200 disabled:opacity-40"
                                title="Ablehnen"
                              >
                                <XCircle className="w-4 h-4" />
                              </button>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <input
                                  autoFocus
                                  type="text"
                                  value={rejectReason}
                                  onChange={e => setRejectReason(e.target.value)}
                                  onKeyDown={e => e.key === 'Enter' && rejectProduct(p.id, rejectReason)}
                                  placeholder="Ablehnungsgrund…"
                                  className="text-[12px] border border-[#8B1E3F]/25 bg-white rounded-lg px-2.5 py-1 focus:outline-none focus:border-[#8B1E3F]/25 w-40 transition-all duration-200"
                                  style={{ fontFamily: 'var(--font-league-spartan)' }}
                                />
                                <button
                                  onClick={() => rejectProduct(p.id, rejectReason)}
                                  disabled={acting === p.id}
                                  className="h-6 px-2.5 rounded-lg text-[12px] font-medium text-white bg-[#8B1E3F] hover:bg-[#8B1E3F] transition-all duration-200 disabled:opacity-40"
                                  style={{ fontFamily: 'var(--font-league-spartan)' }}
                                >
                                  OK
                                </button>
                                <button
                                  onClick={() => setRejectingId(null)}
                                  className="h-6 px-2 rounded-lg text-[12px] text-[#6B6B6B] hover:text-[#0A0A0A] transition-all duration-200"
                                  style={{ fontFamily: 'var(--font-league-spartan)' }}
                                >
                                  ×
                                </button>
                              </div>
                            )}
                          </>
                        )}
                        {/* Hide */}
                        {!isArch && isProductLive(p.status) && (
                          <button
                            onClick={() => setConfirmHide(p)} disabled={acting === p.id}
                            className="p-1.5 rounded-lg text-[#6B6B6B] hover:bg-[#F5F5F0] transition-all duration-200 disabled:opacity-40"
                            title="Verstecken"
                          >
                            <EyeOff className="w-4 h-4" />
                          </button>
                        )}
                        {/* Reactivate a product an admin hid; one the brand took off itself is the brand's to put back */}
                        {!isArch && productStatusTab(p.status) === 'SUSPENDED' && (
                          <button
                            onClick={() => act(p.id, 'approve')} disabled={acting === p.id}
                            className="p-1.5 rounded-lg text-[#1A5A3C] hover:bg-[#1A5A3C]/6 transition-all duration-200 disabled:opacity-40"
                            title="Reaktivieren"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {/* Restore from archive */}
                        {isArch && (
                          <button
                            onClick={() => unarchive(p.id)}
                            className="flex items-center gap-1.5 h-6 px-2.5 rounded-lg text-[12px] font-medium text-[#1A5A3C] bg-[#1A5A3C]/6 hover:bg-[#1A5A3C]/6 transition-all duration-200"
                            style={{ fontFamily: 'var(--font-league-spartan)' }}
                            title="Aus dem Archiv zurückholen"
                          >
                            <ArchiveRestore className="w-3.5 h-3.5" />
                            Wiederherstellen
                          </button>
                        )}
                        {/* Archive — two-step: a live product must be hidden first, so the
                            button only appears once the product is off the storefront. */}
                        {!isArch && !isProductLive(p.status) && (
                          confirmArchive !== p.id ? (
                            <button
                              onClick={() => setConfirmArchive(p.id)}
                              className="p-1.5 rounded-lg text-[#6B6B6B] hover:bg-[#F5F5F0] hover:text-[#6B6B6B] transition-all duration-200"
                              title="Archivieren"
                            >
                              <Archive className="w-4 h-4" />
                            </button>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => archive(p.id)}
                                className="text-[12px] text-[#370E4D] font-medium hover:underline"
                                style={{ fontFamily: 'var(--font-league-spartan)' }}
                              >
                                Archivieren
                              </button>
                              <button
                                onClick={() => setConfirmArchive(null)}
                                className="text-[12px] text-[#6B6B6B] hover:underline"
                                style={{ fontFamily: 'var(--font-league-spartan)' }}
                              >
                                Abbrechen
                              </button>
                            </div>
                          )
                        )}
                      </div>
                      {actionErr?.id === p.id && (
                        <p
                          className="text-[12px] text-[#8B1E3F] mt-1 max-w-[200px] leading-snug"
                          style={{ fontFamily: 'var(--font-league-spartan)' }}
                        >
                          {actionErr.msg}
                        </p>
                      )}
                    </TD>
                  </TableRow>

                  {editing === p.id && draft && (
                    <tr className="border-b border-[#F0F0EB]" style={{ background: '#F8F8F5' }}>
                      <td colSpan={9} className="px-6 py-6">
                        <div className="flex gap-6">

                          {/* Media editor */}
                          <MediaEditor productId={p.id} />

                          {/* Form */}
                          <div className="flex-1 space-y-4">

                            {/* Name / Kategorie / Geschlecht — Preis liegt auf Listings,
                                Status wird über Genehmigen/Verstecken gesteuert */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                              <div>
                                <FLabel>Name</FLabel>
                                <FInput value={draft.name} onChange={v => setField('name', v)} />
                              </div>
                              <div>
                                <FLabel>Kategorie</FLabel>
                                <FInput value={draft.category} onChange={v => setField('category', v)} />
                              </div>
                              <div>
                                <FLabel>Geschlecht</FLabel>
                                <FSelect value={draft.gender} onChange={v => setField('gender', v)} options={GENDER_OPTIONS} />
                              </div>
                            </div>

                            {/* Beschreibung */}
                            <div>
                              <FLabel>Beschreibung</FLabel>
                              <FTextarea value={draft.description} onChange={v => setField('description', v)} rows={3} />
                            </div>

                            {/* Material / Pflege / Kollektion / Herkunft */}
                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                              <div>
                                <FLabel>Material</FLabel>
                                <FInput value={draft.material} onChange={v => setField('material', v)} />
                              </div>
                              <div>
                                <FLabel>Pflegehinweise</FLabel>
                                <FInput value={draft.careInstructions} onChange={v => setField('careInstructions', v)} />
                              </div>
                              <div>
                                <FLabel>Kollektion</FLabel>
                                <FInput value={draft.collectionName} onChange={v => setField('collectionName', v)} />
                              </div>
                              <div>
                                <FLabel>Herkunftsland</FLabel>
                                <FInput value={draft.originCountry} onChange={v => setField('originCountry', v)} />
                              </div>
                            </div>

                            {/* Katalogkategorie — multi-chip, bis zu 3 */}
                            <div>
                              <div className="flex items-center gap-2 mb-1.5">
                                <p className="text-[12px] uppercase tracking-[0.10em] text-[#6B6B6B] font-medium"
                                  style={{ fontFamily: 'var(--font-league-spartan)' }}>
                                  Katalogkategorie
                                </p>
                                <span
                                  className="text-[12px] px-2 py-0.5 rounded-md"
                                  style={{ fontFamily: 'var(--font-league-spartan)', background: '#EBEBEB', color: '#6B6B6B' }}
                                >
                                  {draft.catalogueCategory.length > 0
                                    ? `${draft.catalogueCategory.length} / 3 gewählt`
                                    : 'optional · max. 3'}
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-2">
                                {CATALOGUE_CATEGORIES.map(cat => {
                                  const isSelected = draft.catalogueCategory.includes(cat)
                                  const atMax = draft.catalogueCategory.length >= 3 && !isSelected
                                  const c = CATALOGUE_COLORS[cat]
                                  return (
                                    <button
                                      key={cat}
                                      type="button"
                                      disabled={atMax}
                                      onClick={() => {
                                        const next = isSelected
                                          ? draft.catalogueCategory.filter(x => x !== cat)
                                          : [...draft.catalogueCategory, cat]
                                        setField('catalogueCategory', next)
                                      }}
                                      className="px-3.5 py-1.5 rounded-full text-[12px] font-medium border transition-all duration-200"
                                      style={{
                                        fontFamily: 'var(--font-league-spartan)',
                                        letterSpacing: '0.04em',
                                        background: isSelected ? c.activeBg : atMax ? '#F5F5F0' : c.idleBg,
                                        color: isSelected ? c.activeText : atMax ? '#C0C0BC' : c.idleText,
                                        borderColor: isSelected ? c.activeBg : atMax ? '#E8E8E8' : c.idleBorder,
                                        cursor: atMax ? 'not-allowed' : 'pointer',
                                        opacity: atMax ? 0.5 : 1,
                                      }}
                                    >
                                      {cat}
                                    </button>
                                  )
                                })}
                              </div>
                            </div>

                            {/* Inspirationsgeschichte — optional toggle */}
                            <div>
                              <div className="flex items-center justify-between mb-2">
                                <div>
                                  <p className="text-[12px] uppercase tracking-[0.10em] text-[#6B6B6B] font-medium"
                                    style={{ fontFamily: 'var(--font-league-spartan)' }}>
                                    Inspirationsgeschichte
                                  </p>
                                  <p className="text-[12px] text-[#767676] mt-0.5"
                                    style={{ fontFamily: 'var(--font-league-spartan)' }}>
                                    Optional — nicht erforderlich
                                  </p>
                                </div>
                                {/* Toggle switch */}
                                <button
                                  type="button"
                                  onClick={() => setField('inspirationStory', draft.inspirationStory === null ? '' : null)}
                                  className="flex items-center gap-2 transition-all duration-200"
                                  title={draft.inspirationStory === null ? 'Aktivieren' : 'Deaktivieren'}
                                >
                                  <span
                                    className="text-[12px] font-medium transition-colors duration-200"
                                    style={{
                                      fontFamily: 'var(--font-league-spartan)',
                                      color: draft.inspirationStory === null ? '#C0C0BC' : '#370E4D',
                                    }}
                                  >
                                    {draft.inspirationStory === null ? 'Inaktiv' : 'Aktiv'}
                                  </span>
                                  <div
                                    className="relative rounded-full transition-all duration-300"
                                    style={{
                                      width: 34,
                                      height: 18,
                                      background: draft.inspirationStory === null ? '#E8E8E8' : '#370E4D',
                                    }}
                                  >
                                    <div
                                      className="absolute rounded-full bg-white shadow-sm transition-all duration-300"
                                      style={{
                                        width: 13,
                                        height: 13,
                                        top: 2.5,
                                        left: draft.inspirationStory === null ? 2.5 : 18.5,
                                      }}
                                    />
                                  </div>
                                </button>
                              </div>

                              {draft.inspirationStory !== null ? (
                                <FTextarea
                                  value={draft.inspirationStory}
                                  onChange={v => setField('inspirationStory', v)}
                                  rows={3}
                                />
                              ) : (
                                <div
                                  className="w-full rounded-lg px-4 py-5 text-center text-[12px]"
                                  style={{
                                    border: '1.5px dashed #E8E8E8',
                                    background: '#FAFAF8',
                                    color: '#767676',
                                    fontFamily: 'var(--font-league-spartan)',
                                  }}
                                >
                                  Kein Text — Schalter aktivieren um eine Geschichte hinzuzufügen
                                </div>
                              )}
                            </div>

                            <SafetySection value={safety.value} onChange={safety.setValue} errors={safety.errors} showEu hints={{ ...p.productSafety, producerGuaranteeYears: p.producerGuaranteeYears }} />

                            {/* Varianten — read-only: Varianten-Updates sind BRAND_PARTNER-only */}
                            {(p.variants?.length ?? 0) > 0 && (
                              <div>
                                <FLabel>Varianten (nur Ansicht — Pflege durch die Marke)</FLabel>
                                <div className="border border-[#E8E8E8] rounded-lg overflow-hidden">
                                  <table className="w-full">
                                    <thead>
                                      <tr style={{ background: '#FAFAF8' }}>
                                        {['Farbe', 'Größe', 'SKU', 'Bestand', 'Gewicht (g)'].map((h, i) => (
                                          <th key={h} className="py-2 px-3 text-left text-[12px] uppercase tracking-[0.10em] font-medium"
                                            style={{ fontFamily: 'var(--font-league-spartan)', color: i === 2 ? '#C0C0BC' : '#6B6B6B' }}>
                                            {h}{i === 2 && ' (auto)'}
                                          </th>
                                        ))}
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {(p.variants ?? []).map(v => (
                                        <tr key={v.id} className="border-t border-[#EBEBEB]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                                          <td className="py-1.5 px-3 text-[13px] text-[#2D2D2D]">{v.color ?? '—'}</td>
                                          <td className="py-1.5 px-3 text-[13px] text-[#2D2D2D]">{v.size ?? '—'}</td>
                                          <td className="py-1.5 px-3 font-mono text-[12px] text-[#6B6B6B]">{v.sku ?? '—'}</td>
                                          <td className="py-1.5 px-3 text-[13px] text-[#2D2D2D]">{v.stockQuantity ?? '—'}</td>
                                          <td className="py-1.5 px-3 text-[13px] text-[#2D2D2D]">{v.weightGrams ?? '—'}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            )}

                            {/* Save / Cancel */}
                            {saveError && (
                              <p className="text-[12px] font-medium text-right" style={{ fontFamily: 'var(--font-league-spartan)', color: '#8B1E3F' }}>
                                {saveError}
                              </p>
                            )}
                            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EBEBEB]">
                              <button
                                onClick={() => { setEditing(null); setDraft(null); setSaveError(null) }}
                                className="h-7 px-3.5 rounded-lg text-[12px] font-medium text-[#6B6B6B] border border-[#E8E8E8] hover:bg-[#F5F5F0] transition-all duration-200"
                                style={{ fontFamily: 'var(--font-league-spartan)' }}
                              >
                                Abbrechen
                              </button>
                              <button
                                onClick={() => saveEdit(p)}
                                disabled={acting === p.id}
                                className="h-7 px-3.5 rounded-lg text-[12px] font-medium text-white transition-all duration-200 disabled:opacity-40"
                                style={{ fontFamily: 'var(--font-league-spartan)', background: '#370E4D' }}
                              >
                                {acting === p.id ? 'Speichert…' : 'Speichern'}
                              </button>
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
                )
              })}
            </tbody>
          </table>
        )}
      </SectionCard>

      {confirmHide && (
        <ActionDialog
          eyebrow="Produkt verstecken"
          orderLabel={confirmHide.name}
          submitLabel="Produkt verstecken"
          busyLabel="Wird versteckt…"
          submitting={acting === confirmHide.id}
          submitColor="#7A5C1E"
          onSubmit={() => act(confirmHide.id, 'hide').then(() => setConfirmHide(null))}
          onClose={() => setConfirmHide(null)}
        >
          <p className="text-[14px] leading-[1.6]" style={{ fontFamily: 'var(--font-league-spartan)', color: '#2D2D2D' }}>
            Das Produkt ist danach nicht mehr im Shop, und die Marke kann es nicht selbst zurückholen.
            Mit „Reaktivieren“ machst du das rückgängig.
          </p>
        </ActionDialog>
      )}
    </div>
  )
}
