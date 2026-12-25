'use client'

import React, { useState, useMemo, useRef, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import PopularProductCard from '@/app/Homepage/components/PopularProductCard'
import { productApi, apiProductToColourwayCards } from '@/lib/api'
import type { ProductCardShape } from '@/lib/api'
import { useIsMobile } from '@/hooks/use-mobile'
import { generateSlug } from '@/lib/product'
import type { FilterState } from '@/lib/browseFilterParams'
import FilterSidebar, { CATEGORIES, catMatchesProduct, genderMatchesProduct } from './FilterSidebar'
import { STANDARD_SORTS, resolveSort, type ProductSort } from '@/lib/productSorts'
import { partitionPreview } from '@/lib/preview'
import SortDropdown from './SortDropdown'
import BlurFilterBar from './BlurFilterBar'
import { useRevealInBatches } from '@/hooks/use-reveal-in-batches'
import type { ApiProduct } from '@/types/api'
import CategoryNavigation from './CategoryNavigation'

// Divisible by both grid widths (2 and 4 columns), so a batch never ends mid-row.
const CARDS_PER_BATCH = 24

interface Props {
  basePath: string
  HeroComponent: React.ComponentType<{ count: number; loading: boolean }>
  /** Restrict the feed to a single brand (matched via generateSlug), e.g. for /marken/[brand]. */
  brandFilter?: string
  /** Overrides the "Zurzeit sind keine Artikel verfügbar" copy shown when the
   *  brand/feed genuinely has zero products (not just zero matches for the
   *  current filter selection). */
  emptyStateMessage?: string
  /** How preview ("Coming Soon") products are placed. Default 'show' (live first, then preview). */
  previewMode?: import('@/lib/preview').PreviewMode
  /** The sort menu; its first entry is the default. `null` while the page is still building
   *  the list, which keeps the loading state up so the grid never reorders on screen. */
  sorts?: ProductSort[] | null
}

function ProductSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <div className="aspect-[3/4] bg-[#F5F5F0] animate-pulse" />
      <div className="h-2.5 w-1/2 bg-[#F0EFEA] animate-pulse" />
      <div className="h-3.5 w-2/3 bg-[#F0EFEA] animate-pulse" />
      <div className="h-2.5 w-1/4 bg-[#F0EFEA] animate-pulse" />
    </div>
  )
}

export default function FeedPageContent({ basePath, HeroComponent, brandFilter, emptyStateMessage, previewMode = 'show', sorts = STANDARD_SORTS }: Props) {
  const sortList = sorts ?? STANDARD_SORTS
  const searchParams = useSearchParams()
  const isMobile     = useIsMobile()
  const filterBarRef = useRef<HTMLDivElement>(null)

  const [navH, setNavH] = useState(70)
  useEffect(() => {
    const header = document.querySelector('header')
    if (!header) return
    // The header changes height while scrolling, so keep tracking the real height from the DOM.
    const measure = () => setNavH(header.getBoundingClientRect().height)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(header, { box: 'border-box' })
    return () => ro.disconnect()
  }, [])

  const [allProducts, setAllProducts] = useState<ProductCardShape[]>([])
  const [productsLoading, setProductsLoading] = useState(true)
  // The full products behind the cards, for quick add.
  const [byId, setById] = useState(new Map<string, ApiProduct>())
  const loading = productsLoading || sorts === null

  const [activeCat, setActiveCat] = useState(() => {
    const cat = searchParams.get('cat')
    return cat && CATEGORIES.some(c => c.id === cat) ? cat : 'alle'
  })
  const [gender, setGender] = useState<('damen' | 'herren')[]>(() => {
    const g = searchParams.get('gender')
    return g === 'damen' ? ['damen'] : g === 'herren' ? ['herren'] : []
  })
  const [filterOpen, setFilterOpen]     = useState(false)
  const [openSections, setOpenSections] = useState<string[]>(['kategorien'])
  const [filters, setFilters]           = useState<FilterState>({
    kategorien: [], farben: [], groessen: [], marken: [], sortieren: '', catalogue: '',
  })
  // '' means "not chosen yet": the list's first sort applies.
  const activeSort = resolveSort(sortList, filters.sortieren)

  useEffect(() => {
    const cat = searchParams.get('cat')
    // Derive the active category from the URL when it changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActiveCat(cat && CATEGORIES.some(c => c.id === cat) ? cat : 'alle')
  }, [searchParams])

  useEffect(() => {
    productApi.list({ size: 200 })
      .then(r => {
        setById(new Map(r.content.map(p => [p.id, p])))
        setAllProducts(r.content.flatMap(apiProductToColourwayCards))
      })
      .catch(() => setAllProducts([]))
      .finally(() => setProductsLoading(false))
  }, [])

  useEffect(() => {
    document.body.style.overflow = filterOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [filterOpen])

  // When scoped to a single brand (e.g. /marken/[brand]), every other filter
  // operates within that brand's products only — never across the whole catalogue.
  const brandScopedProducts = useMemo(
    () => brandFilter ? allProducts.filter(p => generateSlug(p.brandName) === brandFilter) : allProducts,
    [allProducts, brandFilter]
  )

  const availableMarken = useMemo(
    () => [...new Set(brandScopedProducts.map(p => p.brandName))].sort(),
    [brandScopedProducts]
  )

  const visibleProducts = useMemo(() => {
    let r = brandScopedProducts
    if (activeCat !== 'alle')           r = r.filter(p => catMatchesProduct(activeCat, p))
    if (gender.length > 0)              r = r.filter(p => genderMatchesProduct(gender, p))
    if (filters.kategorien.length > 0)  r = r.filter(p => filters.kategorien.some(k => catMatchesProduct(k, p)))
    if (filters.farben.length > 0)      r = r.filter(p => p.colours.some(c =>
      filters.farben.some(f =>
        (c.colorFamily ? c.colorFamily.toUpperCase() === f.toUpperCase() : false) ||
        c.name.toLowerCase() === f.toLowerCase()
      )
    ))
    if (filters.groessen.length > 0)    r = r.filter(p => p.sizes?.some(s => filters.groessen.includes(s)))
    if (filters.marken.length > 0)      r = r.filter(p => filters.marken.includes(p.brandName))
    return partitionPreview(activeSort.apply(r), previewMode)
  }, [brandScopedProducts, activeCat, gender, filters, previewMode, activeSort])

  const { shown, hasMore, showMore, sentinelRef, startRef } = useRevealInBatches(visibleProducts, CARDS_PER_BATCH)

  const activeFilterCount = filters.kategorien.length + filters.farben.length + filters.groessen.length + filters.marken.length

  const toggleFilter = (key: keyof FilterState, val: string) =>
    setFilters(prev => {
      const arr = prev[key] as string[]
      return { ...prev, [key]: arr.includes(val) ? arr.filter(v => v !== val) : [...arr, val] }
    })

  const resetFilters = () =>
    setFilters({ kategorien: [], farben: [], groessen: [], marken: [], sortieren: '', catalogue: '' })

  const toggleGender = (g: 'damen' | 'herren') =>
    setGender(prev => prev.includes(g) ? prev.filter(x => x !== g) : [...prev, g])

  const openAt = (section: string) => {
    setOpenSections(prev => prev.includes(section) ? prev : [...prev, section])
    setFilterOpen(true)
  }

  const toggleSection = (id: string) =>
    setOpenSections(prev => prev.includes(id) ? prev.filter(s => s !== id) : [...prev, id])

  return (
    <div style={{ background: '#fff', fontFamily: 'var(--font-league-spartan)', color: '#0A0A0A', minHeight: '100vh' }}>

      <HeroComponent count={visibleProducts.length} loading={loading} />

      {/* Sticky category strip */}
      <div style={{ position: 'sticky', top: navH, zIndex: 20, background: '#fff', borderBottom: '1px solid #E8E8E8' }}>
        <CategoryNavigation basePath={basePath} />
      </div>

      {/* Filter bar */}
      <div ref={filterBarRef} style={{
        maxWidth: 1800, margin: '0 auto',
        padding: isMobile ? '12px 16px' : '14px 48px',
        borderBottom: '1px solid #E8E8E8',
        display: 'flex', flexWrap: isMobile ? 'wrap' : 'nowrap',
        alignItems: 'center', justifyContent: 'space-between',
        gap: isMobile ? '10px' : 0,
      }}>

        {/* Gender toggles */}
        <div style={{ display: 'flex', gap: 0, alignItems: 'center' }}>
          {(['Damen', 'Herren'] as const).map((label) => {
            const id           = label.toLowerCase() as 'damen' | 'herren'
            const noneSelected = gender.length === 0
            const isSelected   = gender.includes(id)
            const isActive     = noneSelected || isSelected
            const accentColor  = id === 'damen' ? '#C41E3A' : '#2457A3'
            return (
              <button key={id} onClick={() => toggleGender(id)} style={{
                position: 'relative', background: 'none', border: 'none', cursor: 'pointer',
                padding: '2px 16px 5px 0', fontFamily: 'inherit', fontSize: 10,
                letterSpacing: '0.14em', textTransform: 'uppercase',
                color: isActive ? '#0A0A0A' : '#BBBBBB',
                fontWeight: isSelected ? 600 : 400,
                transition: 'color 200ms cubic-bezier(0.16,1,0.3,1)',
              }}>
                {label}
                <span style={{
                  position: 'absolute', left: 0, right: 16, bottom: 0,
                  height: 2, background: accentColor, transformOrigin: 'left',
                  transform: isSelected ? 'scaleX(1)' : 'scaleX(0)',
                  transition: 'transform 350ms cubic-bezier(0.16,1,0.3,1)',
                  borderRadius: 1,
                }} />
              </button>
            )
          })}
        </div>

        {/* Filter + Sort */}
        <div style={{ display: 'flex', gap: isMobile ? 16 : 24, alignItems: 'center' }}>
          <button onClick={() => setFilterOpen(true)} style={{
            background: 'transparent', border: 'none', cursor: 'pointer',
            fontSize: 10, letterSpacing: '0.18em', textTransform: 'uppercase',
            color: '#0A0A0A', fontFamily: 'inherit', padding: 0, position: 'relative',
          }}>
            Filter
            {activeFilterCount > 0 && (
              <span style={{
                position: 'absolute', top: -7, right: -11,
                background: '#370E4D', color: '#fff', fontSize: 8,
                width: 13, height: 13, borderRadius: '50%',
                display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600,
                paddingLeft: 0.5,
              }}>
                {activeFilterCount}
              </span>
            )}
          </button>
          <span style={{ width: 1, height: 12, background: '#D8D8D8', flexShrink: 0 }} />
          <SortDropdown
            sorts={sortList}
            value={activeSort.id}
            onChange={(id) => setFilters(prev => ({ ...prev, sortieren: id }))}
            align="right"
          />
        </div>
      </div>

      {/* Product grid */}
      {/* scrollMarginTop keeps the first row clear of the header and the sticky category strip. */}
      <section ref={startRef} style={{ maxWidth: 1800, margin: '0 auto', padding: isMobile ? '24px 16px 72px' : '40px 48px 96px', scrollMarginTop: navH + 56 }}>
        {loading ? (
          <div style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)',
            columnGap: isMobile ? 12 : 16, rowGap: isMobile ? 36 : 48,
          }}>
            {Array.from({ length: 8 }).map((_, i) => <ProductSkeleton key={i} />)}
          </div>
        ) : visibleProducts.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '100px 0 140px' }}>
            {emptyStateMessage && activeFilterCount === 0 && activeCat === 'alle' && gender.length === 0 ? (
              <p style={{
                fontFamily: 'var(--font-Cormorant-Garamond)', fontStyle: 'italic',
                fontSize: 26, fontWeight: 300, color: '#0A0A0A',
                margin: '0 0 32px', letterSpacing: '0.01em', maxWidth: 420, marginLeft: 'auto', marginRight: 'auto',
              }}>
                {emptyStateMessage}
              </p>
            ) : (
              <>
                <p style={{
                  fontFamily: 'var(--font-Cormorant-Garamond)', fontStyle: 'italic',
                  fontSize: 30, fontWeight: 300, color: '#0A0A0A',
                  margin: '0 0 12px', letterSpacing: '0.01em',
                }}>
                  Keine Artikel gefunden
                </p>
                <p style={{ fontSize: 10, color: '#9B9B9B', letterSpacing: '0.16em', textTransform: 'uppercase', margin: '0 0 32px' }}>
                  {activeFilterCount > 0 || activeCat !== 'alle'
                    ? 'Passe deine Filter an'
                    : 'Zurzeit sind keine Artikel verfügbar'}
                </p>
              </>
            )}
            {(activeFilterCount > 0 || activeCat !== 'alle') && (
              <button onClick={() => { resetFilters(); setActiveCat('alle') }} style={{
                background: 'transparent', border: 'none', cursor: 'pointer',
                fontSize: 10, letterSpacing: '0.18em', textTransform: 'uppercase',
                color: '#0A0A0A', fontFamily: 'inherit', padding: '2px 0',
                borderBottom: '1px solid #0A0A0A',
              }}>
                Filter zurücksetzen
              </button>
            )}
          </div>
        ) : (
          <div style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)',
            columnGap: isMobile ? 12 : 16, rowGap: isMobile ? 36 : 52,
          }}>
            {shown.map(p => (
              <PopularProductCard key={p.id} {...p} colours={p.allColours ?? p.colours} quickAddProduct={byId.get(p.productId)} />
            ))}
          </div>
        )}
        {!loading && hasMore && (
          // Loads by itself as it nears the screen; the button covers keyboard use.
          <div ref={sentinelRef} style={{ textAlign: 'center', paddingTop: 44 }}>
            <button onClick={showMore} style={{
              background: 'transparent', border: 'none', cursor: 'pointer',
              fontSize: 10, letterSpacing: '0.18em', textTransform: 'uppercase',
              color: '#0A0A0A', fontFamily: 'inherit', padding: '26px 0 2px',
              borderBottom: '1px solid #0A0A0A',
            }}>
              Mehr anzeigen
            </button>
          </div>
        )}
      </section>

      <FilterSidebar
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        filters={{ ...filters, sortieren: activeSort.id }}
        setFilters={setFilters}
        openSections={openSections}
        toggleSection={toggleSection}
        toggleFilter={toggleFilter}
        resetFilters={resetFilters}
        resultCount={visibleProducts.length}
        availableMarken={availableMarken}
        sorts={sortList}
      />

      <BlurFilterBar
        watchRef={filterBarRef}
        selectedGenders={gender}
        onGenderToggle={toggleGender}
        activeFilterCount={activeFilterCount}
        onOpenFilter={() => setFilterOpen(true)}
        onOpenAt={openAt}
        sortValue={activeSort.id}
        onSort={(id) => setFilters(prev => ({ ...prev, sortieren: id }))}
        sorts={sortList}
        catalogueValue=""
        onCatalogue={() => {}}
      />
    </div>
  )
}
