'use client'

import { useEffect, useState, type ElementType, type ReactNode } from 'react'
import { LogOut, Menu, X } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface ShellNavItem<T extends string> {
  id: T
  label: string
  icon: ElementType
  /** Number of open tasks behind this page, as text when it is not exact, null when it is not known. */
  badge?: number | string | null
  soon?: boolean
}
export interface ShellNavGroup<T extends string> { group: string; items: ShellNavItem<T>[] }

interface Props<T extends string> {
  portal: string
  nav: ShellNavGroup<T>[]
  active: T
  onSelect: (id: T) => void
  email?: string
  onLogout: () => void
  /** Sits under the wordmark, e.g. the brand and its status. */
  identity?: ReactNode
  /** Right side of the top bar. */
  actions?: ReactNode
  children: ReactNode
}

export default function DashboardShell<T extends string>({
  portal, nav, active, onSelect, email, onLogout, identity, actions, children,
}: Props<T>) {
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false) }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = '' }
  }, [menuOpen])

  const group = nav.find(g => g.items.some(i => i.id === active))
  const current = group?.items.find(i => i.id === active)

  function select(id: T) {
    setMenuOpen(false)
    onSelect(id)
    window.scrollTo?.(0, 0)
  }

  const sidebar = (
    <>
      <div className="px-6 pt-7 pb-6">
        <p className="text-white leading-none" style={{ fontFamily: 'var(--font-cormorant)', fontSize: 30, fontWeight: 400, letterSpacing: '0.03em' }}>
          Enunas
        </p>
        <p className="mt-2 text-[12px] text-white/65">{portal}</p>
      </div>

      {identity && <div className="px-6 py-4 border-t border-white/10">{identity}</div>}

      <nav aria-label="Hauptnavigation" className="flex-1 overflow-y-auto border-t border-white/10 py-4">
        {nav.map(({ group: label, items }) => (
          <div key={label} className="mb-5 last:mb-0">
            {label && <p className="px-6 mb-1.5 text-[12px] text-white/55">{label}</p>}
            {items.map(({ id, label: text, icon: Icon, badge, soon }) => {
              const isActive = id === active
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => select(id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'relative w-full flex items-center gap-3 h-10 px-6 text-left text-[14px] transition-colors duration-200 ease-out-quart',
                    isActive ? 'bg-white/12 text-white font-medium' : soon ? 'text-white/55 hover:text-white/80' : 'text-white/80 hover:bg-white/6 hover:text-white',
                  )}
                >
                  {isActive && <span aria-hidden className="absolute inset-y-0 left-0 w-[3px] bg-white" />}
                  <Icon aria-hidden className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                  <span className="flex-1 truncate">{text}</span>
                  {badge || badge === null ? (
                    <span className="min-w-5 h-5 px-1.5 inline-flex items-center justify-center rounded-full bg-white text-[#370E4D] text-[12px] font-semibold leading-none whitespace-nowrap">
                      {badge ?? <><span aria-hidden>?</span><span className="sr-only">nicht verfügbar</span></>}
                    </span>
                  ) : soon ? <span className="text-[12px] text-white/55">bald</span> : null}
                </button>
              )
            })}
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 px-6 py-4">
        <p className="text-[12px] text-white/65 truncate" title={email}>{email}</p>
        <button type="button" onClick={onLogout}
          className="mt-2 -ml-1 px-1 h-8 inline-flex items-center gap-2 text-[14px] text-white/80 hover:text-white transition-colors duration-200">
          <LogOut aria-hidden className="w-4 h-4" strokeWidth={1.5} /> Abmelden
        </button>
      </div>
    </>
  )

  return (
    <div className="dash min-h-screen bg-[#F5F5F0]">
      <aside className="dash-nav hidden lg:flex fixed inset-y-0 left-0 z-20 w-[240px] flex-col bg-[#370E4D]">{sidebar}</aside>

      {menuOpen && (
        <div role="dialog" aria-modal="true" aria-label="Navigation" className="lg:hidden fixed inset-0 z-50">
          <div aria-hidden className="absolute inset-0 bg-black/40 animate-fade-in" onClick={() => setMenuOpen(false)} />
          <div className="dash-nav dash-drawer relative h-full w-[280px] max-w-[85vw] flex flex-col bg-[#370E4D]">
            {sidebar}
            <button type="button" autoFocus onClick={() => setMenuOpen(false)} aria-label="Menü schließen"
              className="absolute top-5 right-3 w-11 h-11 inline-flex items-center justify-center text-white/80 hover:text-white transition-colors duration-200">
              <X aria-hidden className="w-5 h-5" strokeWidth={1.5} />
            </button>
          </div>
        </div>
      )}

      <div className="lg:pl-[240px]">
        <div className="sticky top-0 z-10 h-14 flex items-center gap-2 bg-white border-b border-[#E8E8E8] pl-2 pr-4 lg:px-10">
          <button type="button" onClick={() => setMenuOpen(true)} aria-label="Menü öffnen" aria-expanded={menuOpen}
            className="lg:hidden w-11 h-11 inline-flex items-center justify-center text-[#0A0A0A]">
            <Menu aria-hidden className="w-5 h-5" strokeWidth={1.5} />
          </button>
          <p className="flex-1 min-w-0 truncate text-[14px] text-[#6B6B6B]">
            {group?.group && <span className="hidden sm:inline">{group.group}<span aria-hidden className="mx-2 text-[#C9C9C9]">/</span></span>}
            <span className="text-[#0A0A0A] font-medium">{current?.label}</span>
          </p>
          {actions}
        </div>
        {/* globals.css zeroes the padding of <main> and fixes <header> for the storefront navbar,
            so padding sits on an inner div and nothing in here uses a <header>. */}
        <main key={active} className="dash-page">
          <div className="max-w-[1480px] px-4 py-6 sm:px-6 lg:px-10 lg:py-9">{children}</div>
        </main>
      </div>
    </div>
  )
}
