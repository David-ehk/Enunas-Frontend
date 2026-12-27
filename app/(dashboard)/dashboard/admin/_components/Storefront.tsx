'use client'

import React, { useState, useEffect, useRef, useMemo } from 'react'
import { removeCuratedId, moveCuratedId, insertCuratedId } from '@/lib/curation'
import { storefrontApi } from '@/lib/api'
import { getTopDesigners, saveTopDesigners, MAX_TOP_DESIGNERS } from '@/lib/topDesigners'
import type { AdminApiProduct, CurationData, Segment } from '@/types/api'
import { GripVertical, X, Plus, Check, Save, Trash2, AlertTriangle } from 'lucide-react'
import { PageHeader, SearchInput, SelectFilter } from './shared'
import UpsellSwitch from './UpsellSwitch'
import { isProductLive } from '@/lib/product'
import { adminProductCover } from '@/lib/adminProductCover'

type SectionTab = 'trendy' | 'drops' | 'recommendations' | 'cartUpsell'
type DragState =
  | { type: 'left'; id: string }
  | { type: 'right'; id: string }

type SaveState = 'idle' | 'saving' | 'saved' | { error: string }

const SECTION_TABS: { id: SectionTab; label: string }[] = [
  { id: 'trendy',          label: 'Trendy' },
  { id: 'drops',           label: 'Drops' },
  { id: 'recommendations', label: 'Empfehlungen' },
  { id: 'cartUpsell',      label: 'Warenkorb' },
]

const SEGMENTS: { id: Segment; label: string; desc: string }[] = [
  { id: 'streetwear',    label: 'Streetwear',    desc: 'Kunden mit höchstem Streetwear-Spend' },
  { id: 'cultural',      label: 'Cultural',      desc: 'Kunden mit höchstem Cultural-Spend' },
  { id: 'athleisure',    label: 'Athleisure',    desc: 'Kunden mit höchstem Athleisure-Spend' },
  { id: 'experimental',  label: 'Experimental',  desc: 'Kunden mit höchstem Experimental-Spend' },
  { id: 'star',          label: 'Star',          desc: 'Top-Käufer — höchster Gesamt-Spend' },
]

function getIds(c: CurationData, section: SectionTab, seg: Segment): string[] {
  if (section === 'trendy') return c.trendy
  if (section === 'drops')  return c.drops
  if (section === 'cartUpsell') return c.cartUpsell ?? []
  return c.recommendations[seg] ?? []
}

function setIds(c: CurationData, section: SectionTab, seg: Segment, ids: string[]): CurationData {
  if (section === 'trendy') return { ...c, trendy: ids }
  if (section === 'drops')  return { ...c, drops: ids }
  if (section === 'cartUpsell') return { ...c, cartUpsell: ids }
  return { ...c, recommendations: { ...c.recommendations, [seg]: ids } }
}

function getCats(p: AdminApiProduct): string[] {
  if (!p.catalogueCategory) return []
  return Array.isArray(p.catalogueCategory) ? p.catalogueCategory : [p.catalogueCategory]
}

function AvailableCard({ product, isDragOver, onAdd, onDragStart }: {
  product: AdminApiProduct
  isDragOver?: boolean
  onAdd: () => void
  onDragStart: (e: React.DragEvent) => void
}) {
  const img = adminProductCover(product.images)
  return (
    <div
      draggable
      onDragStart={onDragStart}
      onClick={onAdd}
      className="group flex items-center gap-3 px-3 py-2 rounded-lg cursor-grab active:cursor-grabbing transition-all duration-150"
      style={{ background: isDragOver ? '#F0F0EB' : 'transparent' }}
      onMouseEnter={e => { e.currentTarget.style.background = '#F5F5F0' }}
      onMouseLeave={e => { e.currentTarget.style.background = isDragOver ? '#F0F0EB' : 'transparent' }}
    >
      <div className="w-10 h-10 rounded-lg bg-[#F0F0EB] flex-shrink-0 overflow-hidden">
        {img
          ? <img src={img} alt="" className="w-full h-full object-cover" />
          : <div className="w-full h-full" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[12px] font-semibold text-[#0A0A0A] truncate leading-tight"
          style={{ fontFamily: 'var(--font-league-spartan)' }}>
          {product.name}
        </p>
        <p className="text-[12px] text-[#6B6B6B] truncate mt-0.5"
          style={{ fontFamily: 'var(--font-league-spartan)' }}>
          {product.brandName}
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {product.price != null && (
          <span className="text-[12px] text-[#6B6B6B] tabular-nums"
            style={{ fontFamily: 'var(--font-league-spartan)' }}>
            €{Math.round(product.price)}
          </span>
        )}
        <div className="w-5 h-5 rounded-md flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-150"
          style={{ background: '#370E4D' }}>
          <Plus className="w-3 h-3 text-white" />
        </div>
      </div>
    </div>
  )
}

function SelectedCard({ product, index, isDragOver, isAboveFold, onRemove, onDragStart, onDragOver, onDrop }: {
  product: AdminApiProduct | undefined
  index: number
  isDragOver: boolean
  isAboveFold: boolean
  onRemove: () => void
  onDragStart: (e: React.DragEvent) => void
  onDragOver: (e: React.DragEvent) => void
  onDrop: (e: React.DragEvent) => void
}) {
  const img = adminProductCover(product?.images)
  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg border transition-all duration-100 cursor-grab active:cursor-grabbing"
      style={{
        borderColor: isDragOver ? '#370E4D' : isAboveFold ? '#370E4D' : '#E8E8E8',
        borderTopWidth: isDragOver ? 2 : 1,
        borderLeftWidth: isAboveFold ? 3 : 1,
        background: isAboveFold ? 'rgba(55,14,77,0.025)' : 'white',
      }}
    >
      <span
        className="text-[12px] font-bold w-4 text-center shrink-0 tabular-nums"
        style={{ fontFamily: 'var(--font-league-spartan)', color: isAboveFold ? '#370E4D' : '#CDCDCD' }}
      >
        {index + 1}
      </span>
      <GripVertical className="w-3 h-3 text-[#767676] shrink-0" />
      <div className="w-8 h-8 rounded-md bg-[#F0F0EB] flex-shrink-0 overflow-hidden">
        {img
          ? <img src={img} alt="" className="w-full h-full object-cover" />
          : <div className="w-full h-full" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[12px] font-semibold text-[#0A0A0A] truncate leading-tight"
          style={{ fontFamily: 'var(--font-league-spartan)' }}>
          {product?.name ?? '—'}
        </p>
        <p className="text-[12px] text-[#6B6B6B] truncate mt-0.5"
          style={{ fontFamily: 'var(--font-league-spartan)' }}>
          {product?.brandName}
        </p>
      </div>
      <button
        onClick={onRemove}
        className="w-5 h-5 rounded flex items-center justify-center transition-colors duration-150 shrink-0 hover:bg-[#8B1E3F]/6 group/rm"
      >
        <X className="w-3 h-3 text-[#767676] group-hover/rm:text-[#8B1E3F] transition-colors" />
      </button>
    </div>
  )
}

function DropZoneEmpty() {
  return (
    <div className="flex flex-col items-center justify-center h-full py-12 text-center px-4">
      <div className="w-10 h-10 rounded-xl border-2 border-dashed border-[#E8E8E8] flex items-center justify-center mb-3">
        <Plus className="w-4 h-4 text-[#767676]" />
      </div>
      <p className="text-[12px] text-[#6B6B6B]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
        Produkte hierher ziehen oder links anklicken
      </p>
    </div>
  )
}

// Picks the 3 brands featured in /marken's "Top Designer" row. Same localStorage-only
// persistence as the curation tool below (see lib/topDesigners.ts) — this is a preview, not a
// real feature yet: without a backend field, only this admin's own browser ever sees the pick.
function TopDesignerPicker({ brandNames }: { brandNames: string[] }) {
  const [selected, setSelected] = useState<string[]>(() => getTopDesigners())
  const [saved, setSaved] = useState(false)

  function toggle(name: string) {
    setSelected(prev => {
      if (prev.includes(name)) return prev.filter(n => n !== name)
      if (prev.length >= MAX_TOP_DESIGNERS) return prev
      return [...prev, name]
    })
  }

  function save() {
    saveTopDesigners(selected)
    setSaved(true)
    setTimeout(() => setSaved(false), 2200)
  }

  return (
    <div className="rounded-xl p-5" style={{ background: 'white', border: '1px solid #E8E8E8' }}>
      <div className="flex items-center justify-between mb-1">
        <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#0A0A0A]"
          style={{ fontFamily: 'var(--font-league-spartan)' }}>
          Top Designer
        </p>
        <span className="text-[12px] text-[#6B6B6B] tabular-nums" style={{ fontFamily: 'var(--font-league-spartan)' }}>
          {selected.length}/{MAX_TOP_DESIGNERS}
        </span>
      </div>
      <p className="text-[12px] text-[#6B6B6B] mb-4" style={{ fontFamily: 'var(--font-league-spartan)' }}>
        Wähle bis zu {MAX_TOP_DESIGNERS} Marken für die Top-Designer-Auswahl auf /marken.
      </p>

      <div className="flex flex-wrap gap-2 mb-4">
        {brandNames.length === 0
          ? (
            <p className="text-[12px] text-[#6B6B6B]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
              Keine Marken verfügbar.
            </p>
          )
          : brandNames.map(name => {
            const isSelected = selected.includes(name)
            const disabled = !isSelected && selected.length >= MAX_TOP_DESIGNERS
            return (
              <button
                key={name}
                onClick={() => toggle(name)}
                disabled={disabled}
                className="px-3.5 py-1.5 rounded-lg text-[12px] font-semibold border transition-all duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
                style={{
                  fontFamily: 'var(--font-league-spartan)',
                  background: isSelected ? '#370E4D' : 'white',
                  color: isSelected ? '#fff' : '#6B6B6B',
                  borderColor: isSelected ? '#370E4D' : '#E8E8E8',
                }}
              >
                {name}
              </button>
            )
          })}
      </div>

      <div className="flex items-center justify-between gap-4">
        <p className="flex items-center gap-1.5 text-[12px] text-[#7A5C1E]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
          <AlertTriangle className="w-3 h-3 shrink-0" />
          Nur Vorschau in diesem Browser — ohne Backend-Feld sehen echte Besucher diese Auswahl nicht.
        </p>
        <button
          onClick={save}
          className="flex items-center gap-2 h-8 px-4 rounded-lg text-[12px] font-semibold shrink-0 transition-all duration-200"
          style={{
            fontFamily: 'var(--font-league-spartan)',
            background: saved ? '#1A5A3C' : '#370E4D',
            color: '#fff',
          }}
        >
          {saved
            ? <><Check className="w-3.5 h-3.5" /> Gespeichert</>
            : <><Save className="w-3.5 h-3.5" /> Speichern</>}
        </button>
      </div>
    </div>
  )
}

function CurationEditor({ initial, approved }: { initial: CurationData; approved: AdminApiProduct[] }) {
  const [curation, setCuration] = useState<CurationData>(initial)
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [section, setSection]   = useState<SectionTab>('trendy')
  const [segment, setSegment]   = useState<Segment>('streetwear')
  const [search, setSearch]     = useState('')
  const [brandFilter, setBrand] = useState('all')
  const [catFilter, setCat]     = useState('all')
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)
  const [dropZoneActive, setDropZoneActive] = useState(false)
  const dragRef = useRef<DragState | null>(null)
  const saving = saveState === 'saving'
  const saved = saveState === 'saved'

  useEffect(() => {
    // Reset the available-products filters whenever the section tab changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSearch(''); setBrand('all'); setCat('all')
  }, [section])

  const selectedIds = useMemo(() => getIds(curation, section, segment), [curation, section, segment])

  const selectedProducts = useMemo(() =>
    // Curation ids are strings, admin product ids come back numeric, so compare as strings.
    selectedIds.map(id => approved.find(p => String(p.id) === id)).filter((p): p is AdminApiProduct => !!p),
    [selectedIds, approved]
  )

  const available = useMemo(() => {
    const sel = new Set(selectedIds)
    return approved.filter(p => {
      if (sel.has(String(p.id))) return false
      if (search) {
        const q = search.toLowerCase()
        if (!p.name.toLowerCase().includes(q) && !p.brandName?.toLowerCase().includes(q)) return false
      }
      if (brandFilter !== 'all' && p.brandName !== brandFilter) return false
      if (catFilter !== 'all' && !getCats(p).includes(catFilter)) return false
      return true
    })
  }, [approved, selectedIds, search, brandFilter, catFilter])

  const brandOptions = useMemo(() => {
    const set = new Set(approved.map(p => p.brandName).filter(Boolean))
    return [{ value: 'all', label: 'Alle Marken' }, ...Array.from(set).sort().map(b => ({ value: b, label: b }))]
  }, [approved])

  const catOptions = useMemo(() => {
    const set = new Set<string>()
    approved.forEach(p => getCats(p).forEach(c => set.add(c)))
    return [{ value: 'all', label: 'Alle Kategorien' }, ...Array.from(set).sort().map(c => ({ value: c, label: c }))]
  }, [approved])

  // Selected ids can include hidden products the list doesn't render, so every edit goes by
  // product id, never by the position in the rendered list.
  function add(id: string) {
    setCuration(c => setIds(c, section, segment, insertCuratedId(getIds(c, section, segment), id)))
  }

  function remove(id: string) {
    setCuration(c => setIds(c, section, segment, removeCuratedId(getIds(c, section, segment), id)))
  }

  function clearAll() { setCuration(c => setIds(c, section, segment, [])) }

  async function save() {
    setSaveState('saving')
    try {
      // PUT replaces ALL lists, so the complete object goes out; the response is the saved state
      // (duplicates removed, deleted products gone).
      setCuration(await storefrontApi.admin.saveCuration(curation))
      setSaveState('saved')
      setTimeout(() => setSaveState(s => s === 'saved' ? 'idle' : s), 2200)
    } catch (err) {
      // Nothing was saved. Keep the admin's edits so they can fix and retry.
      setSaveState({ error: err instanceof Error ? err.message : 'Speichern fehlgeschlagen.' })
    }
  }

  function handleLeftDragStart(e: React.DragEvent, id: string) {
    e.dataTransfer.effectAllowed = 'copy'
    dragRef.current = { type: 'left', id }
  }

  function handleRightDragStart(e: React.DragEvent, id: string) {
    e.dataTransfer.effectAllowed = 'move'
    dragRef.current = { type: 'right', id }
  }

  function handleItemDragOver(e: React.DragEvent, index: number) {
    e.preventDefault(); e.stopPropagation()
    setDragOverIndex(index)
  }

  function handleItemDrop(e: React.DragEvent, targetId: string) {
    e.preventDefault(); e.stopPropagation()
    const drag = dragRef.current
    if (!drag) return
    const edit = drag.type === 'left' ? insertCuratedId : moveCuratedId
    setCuration(c => setIds(c, section, segment, edit(getIds(c, section, segment), drag.id, targetId)))
    dragRef.current = null; setDragOverIndex(null)
  }

  function handleContainerDragOver(e: React.DragEvent) {
    e.preventDefault(); setDropZoneActive(true)
  }

  function handleContainerDrop(e: React.DragEvent) {
    e.preventDefault(); setDropZoneActive(false)
    const drag = dragRef.current
    if (!drag || drag.type !== 'left') { dragRef.current = null; setDragOverIndex(null); return }
    setCuration(c => setIds(c, section, segment, insertCuratedId(getIds(c, section, segment), drag.id)))
    dragRef.current = null; setDragOverIndex(null)
  }

  const currentSegment = SEGMENTS.find(s => s.id === segment)
  const fold = section === 'cartUpsell' ? 3 : 4

  return (
    // Inert while saving: the server's response replaces the state, so an edit made meanwhile
    // would be silently lost.
    <div className="space-y-5" inert={saving}>
      {/* Section tabs */}
      <div className="flex gap-1 p-1 rounded-xl w-fit"
        style={{ background: 'white', border: '1px solid #E8E8E8' }}>
        {SECTION_TABS.map(t => (
          <button
            key={t.id}
            onClick={() => setSection(t.id)}
            className="px-5 py-1.5 rounded-lg text-[12px] font-semibold transition-all duration-200"
            style={{
              fontFamily: 'var(--font-league-spartan)',
              letterSpacing: '0.06em',
              background: section === t.id ? '#370E4D' : 'transparent',
              color: section === t.id ? '#fff' : '#6B6B6B',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Segment selector (recommendations only) */}
      {section === 'trendy' && (
        <p className="text-[12px] text-[#6B6B6B] uppercase tracking-[0.1em]"
          style={{ fontFamily: 'var(--font-league-spartan)' }}>
          Erscheint ganz oben auf /trendy
        </p>
      )}

      {section === 'cartUpsell' && (
        <p className="text-[12px] text-[#6B6B6B] uppercase tracking-[0.1em]"
          style={{ fontFamily: 'var(--font-league-spartan)' }}>
          Erscheint im Warenkorb unter „Empfohlen für dich“
        </p>
      )}

      {section === 'recommendations' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            {SEGMENTS.map(s => (
              <button
                key={s.id}
                onClick={() => setSegment(s.id)}
                className="px-3.5 py-1.5 rounded-lg text-[12px] font-semibold border transition-all duration-150"
                style={{
                  fontFamily: 'var(--font-league-spartan)',
                  letterSpacing: '0.08em',
                  background: segment === s.id ? '#370E4D' : 'white',
                  color: segment === s.id ? '#fff' : '#6B6B6B',
                  borderColor: segment === s.id ? '#370E4D' : '#E8E8E8',
                }}
              >
                {s.label}
                {(curation.recommendations[s.id]?.length ?? 0) > 0 && (
                  <span className="ml-1.5 tabular-nums opacity-70">
                    {curation.recommendations[s.id].length}
                  </span>
                )}
              </button>
            ))}
          </div>
          {currentSegment && (
            <p className="text-[12px] text-[#6B6B6B] uppercase tracking-[0.1em]"
              style={{ fontFamily: 'var(--font-league-spartan)' }}>
              {currentSegment.desc}
            </p>
          )}
        </div>
      )}

      {/* Two-panel layout */}
      <div className="flex gap-5" style={{ minHeight: 520 }}>

        {/* ── Left: Available products ── */}
        <div className="flex-1 flex flex-col gap-3 min-w-0">
          <div className="flex items-center justify-between">
            <p className="text-[12px] uppercase tracking-[0.06em] font-semibold text-[#6B6B6B]"
              style={{ fontFamily: 'var(--font-league-spartan)' }}>
              Alle Produkte
              <span className="ml-1.5 text-[#6B6B6B] font-normal">{available.length}</span>
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex-1 min-w-[160px]">
              <SearchInput value={search} onChange={setSearch} placeholder="Name oder Marke…" />
            </div>
            <SelectFilter value={brandFilter} onChange={setBrand} options={brandOptions} />
            <SelectFilter value={catFilter}   onChange={setCat}   options={catOptions} />
          </div>

          <div className="flex-1 overflow-y-auto rounded-xl p-2"
            style={{ background: 'white', border: '1px solid #E8E8E8', maxHeight: 480 }}>
            {available.length === 0
              ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <p className="text-[12px] text-[#6B6B6B]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                    Keine Produkte gefunden
                  </p>
                </div>
              )
              : (
                <div className="space-y-0.5">
                  {available.map(p => (
                    <AvailableCard
                      key={p.id}
                      product={p}
                      onAdd={() => add(String(p.id))}
                      onDragStart={e => handleLeftDragStart(e, String(p.id))}
                    />
                  ))}
                </div>
              )
            }
          </div>
        </div>

        {/* ── Right: Curated selection ── */}
        <div className="w-[300px] flex-shrink-0 flex flex-col gap-3">
          <div className="flex items-center justify-between h-5">
            <p className="text-[12px] uppercase tracking-[0.06em] font-semibold text-[#6B6B6B]"
              style={{ fontFamily: 'var(--font-league-spartan)' }}>
              Kuratierte Auswahl
              <span className="ml-1.5 text-[#6B6B6B] font-normal">{selectedProducts.length}</span>
              {selectedIds.length > selectedProducts.length && (
                <span className="ml-1.5 text-[#6B6B6B] font-normal normal-case tracking-normal">
                  (+{selectedIds.length - selectedProducts.length} ausgeblendet, bleiben gespeichert)
                </span>
              )}
            </p>
            {selectedIds.length > 0 && (
              <button
                onClick={clearAll}
                className="flex items-center gap-1 text-[12px] text-[#6B6B6B] hover:text-[#8B1E3F] transition-colors duration-150"
                style={{ fontFamily: 'var(--font-league-spartan)' }}
              >
                <Trash2 className="w-3 h-3" /> Alle entfernen
              </button>
            )}
          </div>

          {/* fold indicator legend */}
          <div className="h-8 flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md"
              style={{ background: 'rgba(55,14,77,0.07)', border: '1px solid rgba(55,14,77,0.15)' }}>
              <span className="w-2 h-2 rounded-sm flex-shrink-0" style={{ background: '#370E4D' }} />
              <span className="text-[12px] font-semibold uppercase tracking-[0.1em]"
                style={{ fontFamily: 'var(--font-league-spartan)', color: '#370E4D' }}>
                Direkt sichtbar (1–{fold})
              </span>
            </span>
            {selectedProducts.length > fold && (
              <span className="text-[12px] text-[#6B6B6B]"
                style={{ fontFamily: 'var(--font-league-spartan)' }}>
                +{selectedProducts.length - fold} {section === 'cartUpsell' ? 'als Ersatz' : 'auf Klick'}
              </span>
            )}
          </div>

          <div
            className="flex-1 overflow-y-auto rounded-xl p-2 transition-all duration-150"
            style={{
              background: dropZoneActive ? '#F8F8F5' : 'white',
              border: `1px solid ${dropZoneActive ? '#370E4D' : '#E8E8E8'}`,
              maxHeight: 480,
            }}
            onDragOver={handleContainerDragOver}
            onDragLeave={() => { setDropZoneActive(false); setDragOverIndex(null) }}
            onDrop={handleContainerDrop}
          >
            {selectedProducts.length === 0
              ? <DropZoneEmpty />
              : (
                <div className="space-y-1">
                  {selectedProducts.map((p, i) => (
                    <React.Fragment key={p.id}>
                      <SelectedCard
                        product={p}
                        index={i}
                        isDragOver={dragOverIndex === i}
                        isAboveFold={i < fold}
                        onRemove={() => remove(String(p.id))}
                        onDragStart={e => handleRightDragStart(e, String(p.id))}
                        onDragOver={e => handleItemDragOver(e, i)}
                        onDrop={e => handleItemDrop(e, String(p.id))}
                      />
                      {i === fold - 1 && selectedProducts.length > fold && (
                        <div className="flex items-center gap-2 py-1.5 px-1">
                          <div className="flex-1 h-px" style={{ background: '#E8E8E8' }} />
                          <span className="text-[12px] uppercase tracking-[0.06em] text-[#6B6B6B] shrink-0"
                            style={{ fontFamily: 'var(--font-league-spartan)' }}>
                            {section === 'cartUpsell' ? 'Ersatz, falls oben etwas fehlt' : 'nur auf „Weitere anzeigen“'}
                          </span>
                          <div className="flex-1 h-px" style={{ background: '#E8E8E8' }} />
                        </div>
                      )}
                    </React.Fragment>
                  ))}
                </div>
              )
            }
          </div>
        </div>
      </div>

      {/* Save footer */}
      <div className="flex items-center justify-end gap-4 pt-2">
        {typeof saveState === 'object' && (
          <p role="alert" className="flex items-center gap-1.5 text-[12px] text-[#8B1E3F]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            Nicht gespeichert: {saveState.error}
          </p>
        )}
        <button
          onClick={save}
          disabled={saving}
          className="flex items-center gap-2 h-9 px-5 rounded-xl text-[12px] font-semibold transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed"
          style={{
            fontFamily: 'var(--font-league-spartan)',
            letterSpacing: '0.06em',
            background: saved ? '#1A5A3C' : '#370E4D',
            color: '#fff',
          }}
        >
          {saved
            ? <><Check className="w-3.5 h-3.5" /> Gespeichert</>
            : <><Save className="w-3.5 h-3.5" /> {saving ? 'Wird gespeichert…' : 'Änderungen speichern'}</>}
        </button>
      </div>
    </div>
  )
}

export default function Storefront({ products }: { products: AdminApiProduct[] }) {
  // The editor only mounts once the saved lists are here: an editor that never loaded would
  // PUT empty lists over them, and edits made while loading would be overwritten.
  const [curation, setCuration] = useState<CurationData | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    // Always the admin GET: the public one omits hidden products, and a PUT built from it
    // would delete them from the lists.
    storefrontApi.admin.getCuration()
      .then(c => { if (!cancelled) setCuration(c) })
      .catch(() => { if (!cancelled) setLoadFailed(true) })
    return () => { cancelled = true }
  }, [])

  const approved = useMemo(() => products.filter(p => isProductLive(p.status)), [products])
  const brandNames = useMemo(
    () => [...new Set(approved.map(p => p.brandName).filter(Boolean))].sort(),
    [approved]
  )

  return (
    <div className="space-y-5">
      <PageHeader
       
        title="Sortiment"
        italicTitle="kuratieren."
        noBorder
      />

      <TopDesignerPicker brandNames={brandNames} />

      <UpsellSwitch />

      {curation ? (
        <CurationEditor initial={curation} approved={approved} />
      ) : loadFailed ? (
        <p role="alert" className="flex items-center gap-1.5 text-[12px] text-[#8B1E3F]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          Gespeicherte Auswahl konnte nicht geladen werden. Bitte Seite neu laden.
        </p>
      ) : (
        <p className="text-[12px] text-[#6B6B6B]" style={{ fontFamily: 'var(--font-league-spartan)' }}>
          Auswahl wird geladen…
        </p>
      )}
    </div>
  )
}
