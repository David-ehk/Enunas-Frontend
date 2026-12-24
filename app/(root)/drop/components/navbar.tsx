"use client"

import { formatEuro } from '@/lib/format'
import { useState, useEffect, useRef, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Sidebar from '../../../Homepage/components/Sidebar'
import Searchbar, { type SearchResult } from '../../../Homepage/components/Searchbar'
import Link from 'next/link'
import { useCart } from '@/app/context/CartContext'
import { useAuth } from '@/app/context/AuthContext'
import { useWishlist } from '@/app/context/WishlistContext'
import { productApi } from '@/lib/api'
import { generateSlug } from '@/lib/product'
import { trackSearch } from '@/lib/analyticsEvents'

const STORAGE_KEY = 'enunas_recent_searches'
const MAX_RECENT  = 6

const SEARCH_HIGHLIGHTS = [
  { label: 'Neue Arrivals',    href: '/neu' },
  { label: 'Trendy',          href: '/trendy' },
  { label: 'Drops',           href: '/drop' },
  { label: 'Alle Bekleidung', href: '/bekleidung' },
  { label: 'Catalogue',       href: '/catalogue' },
]

// ─── Icons (module scope — stable identity, no closure over render state) ──────

const HamburgerIconSvg = (props: React.SVGProps<SVGSVGElement>) => (
  <svg width="25" height="25" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" {...props}>
    <path d="M4 9H20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M4 15H20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
)

const SearchIconSvg = (props: React.SVGProps<SVGSVGElement>) => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg" {...props}>
    <path d="M19 19L13.8 13.8M16 8.5C16 12.6421 12.6421 16 8.5 16C4.35786 16 1 12.6421 1 8.5C1 4.35786 4.35786 1 8.5 1C12.6421 1 16 4.35786 16 8.5Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
)

const AccountIconSvg = (props: React.SVGProps<SVGSVGElement>) => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg" {...props}>
    <path d="M16.6668 17.5V15.8333C16.6668 14.9493 16.3156 14.1014 15.6905 13.4763C15.0654 12.8512 14.2176 12.5 13.3335 12.5H6.66683C5.78277 12.5 4.93493 12.8512 4.30981 13.4763C3.68469 14.1014 3.3335 14.9493 3.3335 15.8333V17.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M10.0002 9.16667C11.8412 9.16667 13.3335 7.67428 13.3335 5.83333C13.3335 3.99238 11.8412 2.5 10.0002 2.5C8.15921 2.5 6.66683 3.99238 6.66683 5.83333C6.66683 7.67428 8.15921 9.16667 10.0002 9.16667Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
)

const HeartIconSvg = (props: React.SVGProps<SVGSVGElement>) => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg" {...props}>
    <path d="M10.0002 17.5L8.75016 16.3604C4.50016 12.52 1.66683 9.96 1.66683 6.75C1.66683 4.19 3.68349 2.16667 6.2335 2.16667C7.66683 2.16667 9.05016 2.85 10.0002 3.93333C10.9502 2.85 12.3335 2.16667 13.7668 2.16667C16.3168 2.16667 18.3335 4.19 18.3335 6.75C18.3335 9.96 15.5002 12.52 11.2502 16.3696L10.0002 17.5Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
)

const CartIconSvg = (props: React.SVGProps<SVGSVGElement>) => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg" {...props}>
    <path d="M5 1.66667L2.5 5.00001V16.6667C2.5 17.1087 2.67559 17.5326 2.98816 17.8452C3.30072 18.1577 3.72464 18.3333 4.16667 18.3333H15.8333C16.2754 18.3333 16.6993 18.1577 17.0118 17.8452C17.3244 17.5326 17.5 17.1087 17.5 16.6667V5.00001L15 1.66667H5Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M2.5 5H17.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M13.3332 8.33333C13.3332 9.2174 12.9821 10.0652 12.357 10.6904C11.7319 11.3155 10.884 11.6667 9.99984 11.6667C9.11579 11.6667 8.26794 11.3155 7.64282 10.6904C7.0177 10.0652 6.6665 9.2174 6.6665 8.33333" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
)

const BADGE = "absolute z-2 top-[-6px] right-[-8px] bg-[#370E4D] text-white text-[10px] w-4 h-4 rounded-full flex items-center justify-center"

const DropNavbar = () => {
  const [sidebarOpen, setSidebarOpen]     = useState(false)
  const searchTriggers = useRef<(HTMLButtonElement | null)[]>([])
  const [searchOpen, setSearch]           = useState(false)
  const [searchResults, setSearchResults] = useState<SearchResult[] | null>(null)
  const [searchLoading, setSearchLoading] = useState(false)
  const [recentSearches, setRecentSearches] = useState<string[]>([])
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const router = useRouter()
  const { itemCount }      = useCart()
  const { isAuthenticated } = useAuth()
  // Mirrors the account dot above: saved items hydrate from localStorage after mount.
  const { items: wishlistItems } = useWishlist()
  const savedCount = wishlistItems.length

  // Load recents from localStorage — seed demo data if empty
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as string[]
      // localStorage hydration — deferred past first render to avoid an SSR mismatch.
      if (stored.length === 0) {
        const demo = ['Vivienne Westwood', 'Jacken', 'Sneaker']
        localStorage.setItem(STORAGE_KEY, JSON.stringify(demo))
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setRecentSearches(demo)
      } else {
        setRecentSearches(stored)
      }
    } catch {}
  }, [])

  // ⌘K / Ctrl+K to toggle search
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        setSearch(open => !open)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  const addRecentSearch = useCallback((q: string) => {
    setRecentSearches(prev => {
      const updated = [q, ...prev.filter(s => s !== q)].slice(0, MAX_RECENT)
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(updated)) } catch {}
      return updated
    })
  }, [])

  const removeRecentSearch = useCallback((q: string) => {
    setRecentSearches(prev => {
      const updated = prev.filter(s => s !== q)
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(updated)) } catch {}
      return updated
    })
  }, [])

  const handleQueryChange = useCallback((q: string) => {
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current)
    if (!q.trim()) {
      setSearchResults(null)
      setSearchLoading(false)
      return
    }
    setSearchLoading(true)
    searchTimerRef.current = setTimeout(async () => {
      try {
        const res = await productApi.search(q.trim())
        const results: SearchResult[] = res.content.slice(0, 6).map(p => ({
          id: p.id,
          type: 'product' as const,
          title: p.name,
          subtitle: p.brandName,
          meta: p.price != null
            ? formatEuro(p.price)
            : undefined,
          imageUrl: p.images?.[0],
          href: `/bekleidung/${generateSlug(p.brandName)}/${p.slug}`,
        }))
        setSearchResults(results)
        trackSearch(q, res.content.length)
      } catch {
        setSearchResults([])
      } finally {
        setSearchLoading(false)
      }
    }, 300)
  }, [])

  const handleSearch = useCallback((q: string) => {
    addRecentSearch(q)
    router.push(`/bekleidung?q=${encodeURIComponent(q)}`)
    setSearch(false)
    setSearchResults(null)
  }, [addRecentSearch, router])

  const handleResultSelect = useCallback((result: SearchResult) => {
    if (result.href) {
      addRecentSearch(result.title)
      router.push(result.href)
    }
    setSearch(false)
    setSearchResults(null)
  }, [addRecentSearch, router])

  const handleSearchClose = useCallback(() => {
    setSearch(false)
    // Back to the button that opened it (the phone and the desktop one never show together).
    searchTriggers.current.find(b => b?.offsetParent)?.focus()
    setSearchResults(null)
    setSearchLoading(false)
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current)
  }, [])

  return (
    <header className="sm:px-10 px-4 py-2 fixed z-50 w-full bg-black border-b border-white/10 text-white">
      <nav className="flex justify-between items-center max-w-screen xl:mx-auto z-50">

        {/* Left — hamburger + mobile search */}
        <div className="w-1/4 flex gap-3 pointer-coarse:gap-2 md:gap-8">
          <button onClick={() => setSidebarOpen(true)} aria-label="Menü öffnen" aria-expanded={sidebarOpen}>
            <HamburgerIconSvg className="w-5 h-5 text-white hover:text-white/60 transition-colors duration-200" />
          </button>

          <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

          {/* Single Searchbar instance — portals to body */}
          <Searchbar
            variant="sidebar"
            isOpen={searchOpen}
            onClose={handleSearchClose}
            highlights={SEARCH_HIGHLIGHTS}
            recentSearches={recentSearches}
            results={searchResults}
            loading={searchLoading}
            onQueryChange={handleQueryChange}
            onSearch={handleSearch}
            onResultSelect={handleResultSelect}
            onRemoveRecent={removeRecentSearch}
          />

          <div className="sm:hidden">
            <button
              ref={el => { searchTriggers.current[0] = el }}
              onClick={() => setSearch(true)}
              aria-label="Suche öffnen"
              className="flex items-center gap-1.5 border-none bg-transparent cursor-pointer text-white hover:text-white/60 transition duration-200"
            >
              <SearchIconSvg className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Center — logo */}
        <Link href="/" className="w-1/2 items-center flex justify-center">
          <h1 className="text-3xl sm:text-4xl tracking-wide text-white">Enunas</h1>
        </Link>

        {/* Right — search + account + heart + cart */}
        <div className="flex items-center gap-3 pointer-coarse:gap-2 md:gap-8 text-base w-1/4 justify-end">
          <div className="hidden sm:block">
            <button
              ref={el => { searchTriggers.current[1] = el }}
              onClick={() => setSearch(true)}
              aria-label="Suche öffnen"
              className="flex items-center gap-1.5 border-none bg-transparent cursor-pointer text-white hover:text-white/60 transition duration-200"
            >
              <SearchIconSvg className="w-5 h-5" />
            </button>
          </div>

          <div className="relative">
            <Link href="/account" aria-label="Mein Konto">
              <AccountIconSvg className="w-5 h-5 text-white hover:text-white/60 transition-colors duration-200" />
            </Link>
            {isAuthenticated && (
              <span className="absolute top-[-4px] right-[-4px] w-2 h-2 rounded-full bg-enunas-purple" />
            )}
          </div>

          <div className="hidden sm:block relative">
            <Link
              href="/saved-lists"
              className="relative cursor-pointer"
              aria-label={savedCount > 0 ? `Wunschliste mit ${savedCount} ${savedCount === 1 ? 'Artikel' : 'Artikeln'}` : 'Wunschliste'}
            >
              <HeartIconSvg className="w-5 h-5 text-white hover:text-white/60 transition-colors duration-200" />
            </Link>
            {savedCount > 0 && (
              <span aria-hidden="true" className="absolute top-[-4px] right-[-4px] w-2 h-2 rounded-full bg-enunas-purple" />
            )}
          </div>

          <div>
            <Link href="/cart" className="relative cursor-pointer" aria-label={`Warenkorb mit ${itemCount} Artikeln`}>
              <CartIconSvg className="w-5 h-5 text-white hover:text-white/60 transition-colors duration-200" />
              {itemCount > 0 && (
                <span className={BADGE}>{itemCount > 99 ? '99+' : itemCount}</span>
              )}
            </Link>
          </div>
        </div>
      </nav>
    </header>
  )
}

export default DropNavbar
