'use client'

import type { ProductSort } from '@/lib/productSorts'
import { useState, useEffect, type RefObject } from 'react'
import SortDropdown from './SortDropdown'
import CatalogueDropdown from './CatalogueDropdown'
import { useIsMobile } from '@/hooks/use-mobile'
import { useBottomBarGlass } from '@/hooks/use-bottom-bar-glass'
import { cn } from '@/lib/utils'

const GENDER_ACCENT: Record<'damen' | 'herren', string> = {
  damen:  '#C41E3A',
  herren: '#2457A3',
}

interface BlurFilterBarProps {
  watchRef: RefObject<HTMLElement | null>
  selectedGenders: ('damen' | 'herren')[]
  onGenderToggle: (g: 'damen' | 'herren') => void
  activeFilterCount: number
  onOpenFilter: () => void
  onOpenAt: (section: string) => void
  sortValue: string
  onSort: (id: string) => void
  /** Defaults to STANDARD_SORTS. */
  sorts?: ProductSort[]
  catalogueValue: string
  onCatalogue: (id: string) => void
}

// One entry of the desktop bar.
// `!` because the dropdown triggers that share it carry inline styles.
const ENTRY = cn(
  'flex! w-full items-center justify-center gap-1.5 h-8 px-4!',
  'font-league-spartan text-[10px]! leading-none tracking-[0.14em]! uppercase whitespace-nowrap cursor-pointer',
  'transition-colors! duration-200! ease-out-quart!',
  'hover:text-enunas-purple! hover:bg-white/50! hover:[&_path]:fill-enunas-purple',
  'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-enunas-purple',
)

function GenderButton({
  label, id, selectedGenders, onToggle,
}: {
  label: string
  id: 'damen' | 'herren'
  selectedGenders: ('damen' | 'herren')[]
  onToggle: (g: 'damen' | 'herren') => void
}) {
  const isSelected = selectedGenders.includes(id)
  const isActive   = selectedGenders.length === 0 || isSelected

  return (
    <button
      type="button"
      onClick={() => onToggle(id)}
      aria-pressed={isSelected}
      className={cn(ENTRY, isActive ? 'text-enunas-black' : 'text-enunas-gray-dark', isSelected && 'font-semibold')}
    >
      <span className="relative">
        {label}
        <span
          aria-hidden
          className="absolute inset-x-0 top-[calc(100%+3px)] h-[2px] origin-left transition-transform duration-300 ease-out-expo motion-reduce:transition-none"
          style={{ background: GENDER_ACCENT[id], transform: isSelected ? 'scaleX(1)' : 'scaleX(0)' }}
        />
      </span>
    </button>
  )
}

// The phone strip's Damen / Herren: a tall tap target with a short coloured line below the label.
function StripGenderButton({
  label, id, selectedGenders, onToggle,
}: {
  label: string
  id: 'damen' | 'herren'
  selectedGenders: ('damen' | 'herren')[]
  onToggle: (g: 'damen' | 'herren') => void
}) {
  const isSelected = selectedGenders.includes(id)
  const isActive   = selectedGenders.length === 0 || isSelected

  return (
    <button
      type="button"
      onClick={() => onToggle(id)}
      aria-pressed={isSelected}
      style={{
        background: 'none', border: 'none', cursor: 'pointer',
        padding: '0 10px', minWidth: 44, minHeight: 44,
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 5,
        fontFamily: "'League Spartan', sans-serif",
        fontSize: 9, letterSpacing: '0.16em', textTransform: 'uppercase', whiteSpace: 'nowrap',
        color: isActive ? '#0A0A0A' : '#BBBBBB',
        fontWeight: isSelected ? 600 : 400,
        transition: 'color 200ms cubic-bezier(0.16,1,0.3,1)',
      }}
    >
      {label}
      <span style={{
        width: 16, height: 2, borderRadius: 1, flexShrink: 0,
        background: GENDER_ACCENT[id],
        transform: isSelected ? 'scaleX(1)' : 'scaleX(0)',
        transition: 'transform 350ms cubic-bezier(0.16,1,0.3,1)',
      }} />
    </button>
  )
}

// ── Main component ────────────────────────────────────────────────────────────

/** The filter row's twin: a white strip at the bottom on phones, on larger screens a floating bar in the look of the quick-add size bar (CardQuickAdd). */
export default function BlurFilterBar({
  watchRef,
  selectedGenders,
  onGenderToggle,
  activeFilterCount,
  onOpenFilter,
  sortValue,
  onSort,
  sorts,
  catalogueValue,
  onCatalogue,
}: BlurFilterBarProps) {
  const [visible, setVisible] = useState(false)
  const isMobile = useIsMobile()
  const glass = useBottomBarGlass()

  useEffect(() => {
    const onScroll = () => {
      if (!watchRef.current) return
      const barGone = watchRef.current.getBoundingClientRect().bottom < 0
      // Hide again once the footer scrolls into view so the fixed pill
      // doesn't float on top of the footer at the bottom of the page.
      const footer = document.querySelector('footer')
      const footerVisible = footer ? footer.getBoundingClientRect().top < window.innerHeight : false
      setVisible(barGone && !footerVisible)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    return () => window.removeEventListener('scroll', onScroll)
  }, [watchRef])

  // ── Mobile: full-width bottom bar ─────────────────────────────────────────
  if (isMobile) {
    return (
      <div
        aria-hidden={!visible}
        className={glass}
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 50,
          pointerEvents: visible ? 'auto' : 'none',
          // Hide only after the slide-out finishes, so the exit animation still plays.
          visibility: visible ? 'visible' : 'hidden',
          transition: `transform 450ms cubic-bezier(0.16, 1, 0.3, 1), visibility 0s ${visible ? '0s' : '450ms'}`,
          transform: visible ? 'translateY(0)' : 'translateY(100%)',
        }}
      >
        <div style={{
          display: 'flex',
          alignItems: 'stretch',
          height: 56,
          background: 'rgba(255, 255, 255, 0.96)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          borderTop: '1px solid rgba(232, 232, 232, 0.9)',
          // Safe area for phones with home indicator
          paddingBottom: 'env(safe-area-inset-bottom)',
        }}>

          {/* ── Section 1: Gender toggles ── */}
          <div style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 2,
            borderRight: '1px solid #E8E8E8',
          }}>
            <StripGenderButton
              label="Damen" id="damen"
              selectedGenders={selectedGenders}
              onToggle={onGenderToggle}
            />
            <StripGenderButton
              label="Herren" id="herren"
              selectedGenders={selectedGenders}
              onToggle={onGenderToggle}
            />
          </div>

          {/* ── Section 2: Filter ── */}
          <button
            onClick={onOpenFilter}
            style={{
              flex: 1,
              position: 'relative',
              background: 'none',
              border: 'none',
              borderRight: '1px solid #E8E8E8',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontFamily: "'League Spartan', sans-serif",
              fontSize: 10,
              letterSpacing: '0.18em',
              textTransform: 'uppercase',
              color: activeFilterCount > 0 ? '#370E4D' : '#0A0A0A',
              fontWeight: activeFilterCount > 0 ? 600 : 400,
              transition: 'color 200ms',
              gap: 6,
            }}
          >
            Filter
            {activeFilterCount > 0 && (
              <span style={{
                background: '#370E4D',
                color: '#fff',
                fontSize: 8,
                width: 14,
                height: 14,
                borderRadius: '50%',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 700,
                fontFamily: "'League Spartan', sans-serif",
                flexShrink: 0,
                paddingLeft: 0.5,
              }}>
                {activeFilterCount}
              </span>
            )}
          </button>

          {/* ── Section 3: Sort dropdown ── */}
          <div style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            position: 'relative',
          }}>
            <SortDropdown
              sorts={sorts}
              value={sortValue}
              onChange={onSort}
              align="right"
              dropUp
            />
          </div>

        </div>
      </div>
    )
  }

  // ── Desktop: slim floating bar ────────────────────────────────────────────
  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-7 z-50 flex justify-center">
      <div
        aria-hidden={!visible}
        className={cn(
          'relative flex h-8 items-center',
          'bg-[rgba(245,245,240,0.8)] shadow-[0_2px_10px_rgba(10,10,10,0.14)] backdrop-blur-xl',
          'motion-reduce:transition-none!',
          visible && 'pointer-events-auto',
        )}
        style={{
          // Hide only after the slide-out finishes, so the exit animation still plays.
          visibility: visible ? 'visible' : 'hidden',
          opacity: visible ? 1 : 0,
          // Past its own height and the gap below it.
          transform: visible ? 'translateY(0)' : 'translateY(calc(100% + 40px))',
          transition: `transform 450ms cubic-bezier(0.16, 1, 0.3, 1), opacity 450ms cubic-bezier(0.16, 1, 0.3, 1), visibility 0s ${visible ? '0s' : '450ms'}`,
        }}
      >
        {/* The two slightly purple hairlines, as on the quick-add bar. */}
        <span aria-hidden className="absolute left-0 top-[3px] h-px w-full bg-enunas-purple/30" />
        <span aria-hidden className="absolute bottom-[3px] left-0 h-px w-full bg-enunas-purple/30" />

        <div className="flex-1">
          <GenderButton label="Damen" id="damen" selectedGenders={selectedGenders} onToggle={onGenderToggle} />
        </div>
        <div className="flex-1">
          <GenderButton label="Herren" id="herren" selectedGenders={selectedGenders} onToggle={onGenderToggle} />
        </div>

        <CatalogueDropdown value={catalogueValue} onChange={onCatalogue} align="right" dropUp triggerClassName={ENTRY} />

        <div className="flex-1">
          <button type="button" onClick={onOpenFilter} className={cn(ENTRY, activeFilterCount > 0 ? 'text-enunas-purple' : 'text-enunas-black')}>
            Filter
            {activeFilterCount > 0 && (
              <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-enunas-purple text-[8px] font-semibold tracking-normal text-white">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        <div className="flex-1">
          <SortDropdown sorts={sorts} value={sortValue} onChange={onSort} align="right" dropUp triggerClassName={ENTRY} />
        </div>
      </div>
    </div>
  )
}
