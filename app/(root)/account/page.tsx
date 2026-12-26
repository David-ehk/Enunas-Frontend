'use client'

import { FetchError } from '@/lib/api'
import { signupErrorMessage } from '@/lib/api/errorCopy'
import { useState, useEffect, useCallback, useRef } from 'react'
import Link from 'next/link'
import Navbar from '@/app/Homepage/components/navbar'
import Footer from '@/app/Homepage/components/footer'
import { useAuth } from '@/app/context/AuthContext'
import AccountSidebar, { type AccountSection } from './components/AccountSidebar'
import StatCards from './components/StatCards'
import RecentOrder from './components/RecentOrder'
import WishlistPreview from './components/WishlistPreview'
import Bestellungen from './components/Bestellungen'
import Adressen from './components/Adressen'
import Einstellungen from './components/Einstellungen'
import { orderApi } from '@/lib/api/modules/orderApi'
import { authApi } from '@/lib/api/modules/authApi'
import { customerApi } from '@/lib/api/modules/customerApi'
import { ORDER_PARAM } from '@/lib/account'
import { resolveAccountName } from '@/lib/accountName'
import { LEGAL_LINKS } from '@/lib/legal/seller'
import GoogleLoginButton from '@/components/auth/GoogleLoginButton'
import ForgotPasswordLink from '@/components/auth/ForgotPasswordLink'
import { useWishlist } from '@/app/context/WishlistContext'
import type { ApiOrder } from '@/types/api'
import ReturnReminder from './components/ReturnReminder'
import { returnsAwaitingShipment, type ReturnAwaitingShipment } from '@/lib/returnShipment'

const SECTION_TITLES: Record<AccountSection, string> = {
  uebersicht:    'Übersicht',
  bestellungen:  'Bestellungen',
  wunschliste:   'Wunschliste',
  adressen:      'Adressen',
  einstellungen: 'Einstellungen',
}

function AuthGate({ onSuccess }: { onSuccess: () => void }) {
  const [tab, setTab] = useState<'login' | 'register'>('login')
  // Backend RegisterUserDto only accepts { email, password } — no firstName/lastName. The name is
  // optional here and saved through the profile update right after the first login.
  const [form, setForm] = useState({ email: '', password: '', firstName: '', lastName: '' })
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const { refreshUser } = useAuth()

  const set = (field: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm(f => ({ ...f, [field]: e.target.value }))

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      await authApi.login({ email: form.email, password: form.password })
      await refreshUser()
      onSuccess()
    } catch {
      setError('E-Mail oder Passwort falsch.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      // Signup returns UserResponseDto (no token). Login separately to get token.
      await authApi.signup({ email: form.email, password: form.password })
      await authApi.login({ email: form.email, password: form.password })
      const firstName = form.firstName.trim()
      const lastName = form.lastName.trim()
      if (firstName || lastName) {
        // The account exists at this point; a failed name save must not read as a failed sign-up.
        await customerApi.updateProfile({ firstName, lastName }).catch(() => {})
      }
      await refreshUser()
      onSuccess()
    } catch (err: unknown) {
      const failure = err instanceof FetchError ? err : undefined
      setError(signupErrorMessage(failure?.status, failure?.serverMessage))
    } finally {
      setSubmitting(false)
    }
  }

  const inputClass =
    'w-full border border-[#E8E8E8] px-4 py-3 text-[14px] text-[#0A0A0A] placeholder-[#6B6B6B] focus:outline-none focus:border-[#370E4D] transition-colors duration-200'

  return (
    <div className="max-w-md mx-auto py-12" style={{ fontFamily: 'var(--font-league-spartan)' }}>
      <div className="flex border-b border-[#E8E8E8] mb-8">
        {(['login', 'register'] as const).map(t => (
          <button
            key={t}
            onClick={() => { setTab(t); setError(null) }}
            className={`flex-1 py-3 text-[11px] uppercase tracking-[0.15em] transition-colors duration-200 ${
              tab === t
                ? 'border-b-2 border-[#370E4D] text-[#370E4D]'
                : 'text-[#6B6B6B] hover:text-[#370E4D]'
            }`}
          >
            {t === 'login' ? 'Anmelden' : 'Registrieren'}
          </button>
        ))}
      </div>

      {tab === 'login' ? (
        <>
        <GoogleLoginButton context="login" onError={setError} onSuccess={onSuccess} />
        <form onSubmit={handleLogin} className="space-y-4">
          <input type="email" placeholder="E-Mail" value={form.email} onChange={set('email')} required className={inputClass} />
          <input type="password" placeholder="Passwort" value={form.password} onChange={set('password')} required className={inputClass} />
          <ForgotPasswordLink />
          {error && <p className="text-[13px] text-[#8B1E3F]">{error}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="group relative w-full overflow-hidden disabled:opacity-60 disabled:cursor-not-allowed"
            style={{
              padding: '16px 32px',
              background: '#370E4D',
              fontFamily: 'var(--font-Cormorant-Garamond)',
              fontSize: 'clamp(15px, 4.1vw, 18px)',
              fontWeight: 400,
              letterSpacing: '0.06em',
              color: 'white',
              border: 'none',
              cursor: submitting ? 'not-allowed' : 'pointer',
              transition: 'background-color 300ms',
            }}
            onMouseEnter={e => { if (!submitting) e.currentTarget.style.backgroundColor = '#250838' }}
            onMouseLeave={e => { e.currentTarget.style.backgroundColor = '#370E4D' }}
          >
            <span className="absolute left-1/2 -translate-x-1/2 top-[14%] w-full h-[1px] bg-white/60 transition-all duration-500 ease-out group-hover:w-[70%]" />
            <span className="relative z-10">{submitting ? 'Bitte warten…' : 'Anmelden'}</span>
            <span className="absolute left-1/2 -translate-x-1/2 bottom-[14%] w-full h-[1px] bg-white/60 transition-all duration-500 ease-out group-hover:w-[70%]" />
          </button>
        </form>
        </>
      ) : (
        <>
        <GoogleLoginButton context="register" onError={setError} onSuccess={onSuccess} />
        <form onSubmit={handleRegister} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <input type="text" placeholder="Vorname" value={form.firstName} onChange={set('firstName')} autoComplete="given-name" className={inputClass} />
            <input type="text" placeholder="Nachname" value={form.lastName} onChange={set('lastName')} autoComplete="family-name" className={inputClass} />
          </div>
          <input type="email" placeholder="E-Mail" value={form.email} onChange={set('email')} required className={inputClass} />
          <input type="password" placeholder="Passwort (mind. 8 Zeichen)" value={form.password} onChange={set('password')} required minLength={8} className={inputClass} />
          <p className="text-[12px] text-[#6B6B6B]">
            Name optional. Du kannst ihn jederzeit unter Einstellungen ändern.
          </p>
          <p className="text-[12px] text-[#6B6B6B]">
            Hinweise zum Datenschutz:{' '}
            <Link href={LEGAL_LINKS.privacy} target="_blank" className="underline underline-offset-4 transition-opacity duration-300 ease-out-expo hover:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-enunas-purple">
              Datenschutzerklärung
            </Link>
          </p>
          {error && <p className="text-[13px] text-[#8B1E3F]">{error}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="group relative w-full overflow-hidden disabled:opacity-60 disabled:cursor-not-allowed"
            style={{
              padding: '16px 32px',
              background: '#370E4D',
              fontFamily: 'var(--font-Cormorant-Garamond)',
              fontSize: 'clamp(15px, 4.1vw, 18px)',
              fontWeight: 400,
              letterSpacing: '0.06em',
              color: 'white',
              border: 'none',
              cursor: submitting ? 'not-allowed' : 'pointer',
              transition: 'background-color 300ms',
            }}
            onMouseEnter={e => { if (!submitting) e.currentTarget.style.backgroundColor = '#250838' }}
            onMouseLeave={e => { e.currentTarget.style.backgroundColor = '#370E4D' }}
          >
            <span className="absolute left-1/2 -translate-x-1/2 top-[14%] w-full h-[1px] bg-white/60 transition-all duration-500 ease-out group-hover:w-[70%]" />
            <span className="relative z-10">{submitting ? 'Bitte warten…' : 'Konto erstellen'}</span>
            <span className="absolute left-1/2 -translate-x-1/2 bottom-[14%] w-full h-[1px] bg-white/60 transition-all duration-500 ease-out group-hover:w-[70%]" />
          </button>
        </form>
        </>
      )}
    </div>
  )
}

export default function AccountPage() {
  const [activeSection, setActiveSection] = useState<AccountSection>('uebersicht')
  const [lastOrder, setLastOrder] = useState<ApiOrder | null | undefined>(undefined)
  const [awaitingShipment, setAwaitingShipment] = useState<ReturnAwaitingShipment[]>([])
  // Set by the overview reminder: Bestellungen opens this return's order and its tracking form.
  const [focusReturn, setFocusReturn] = useState<string | null>(null)
  // Set by a link to one order (order emails, confirmation page): Bestellungen opens that order.
  const [focusOrder, setFocusOrder] = useState<string | null>(null)

  useEffect(() => {
    const orderNumber = new URLSearchParams(window.location.search).get(ORDER_PARAM)
    if (!orderNumber) return
    // Only the browser knows the query of this prerendered page. Kept while the login form shows.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFocusOrder(orderNumber)
    setActiveSection('bestellungen')
  }, [])

  const { user, customer, isAuthenticated, isLoading, refreshUser } = useAuth()
  const { items: wishlistItems } = useWishlist()
  // No profile name yet: borrow the one from the latest order's shipping address.
  const accountName = resolveAccountName(customer, lastOrder?.shippingAddress)
  const greetingName = accountName.firstName || user?.email?.split('@')[0] || ''

  // Save that order name to the profile once, so the account keeps it everywhere (menu,
  // Einstellungen) and not just on this page. One attempt per visit — a failure just leaves
  // the fallback display in place.
  const nameSaveTried = useRef(false)
  useEffect(() => {
    if (nameSaveTried.current || !customer || accountName.source !== 'order') return
    nameSaveTried.current = true
    customerApi
      .updateProfile({ firstName: accountName.firstName, lastName: accountName.lastName })
      .then(() => refreshUser())
      .catch(() => {})
  }, [customer, accountName.source, accountName.firstName, accountName.lastName, refreshUser])

  const loadOverview = useCallback(async () => {
    if (!user || user.role !== 'CUSTOMER') {
      setLastOrder(null)
      return
    }
    try {
      // 10 recent orders: enough to catch every return still inside the 14-day window.
      const orderPage = await orderApi.getMyOrders(0, 10).catch(() => null)
      setLastOrder(orderPage?.content[0] ?? null)
      setAwaitingShipment(returnsAwaitingShipment(orderPage?.content ?? []))
    } catch {
      setLastOrder(null)
    }
  }, [user])

  useEffect(() => {
    // Loads the account overview once auth resolves / when the user changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    // Also on returning to the overview, so a tracking number just saved clears its reminder.
    if (!isLoading && activeSection === 'uebersicht') loadOverview()
  }, [isLoading, loadOverview, activeSection])

  if (!isLoading && !isAuthenticated) {
    return (
      <>
        <Navbar />
        <div
          className="min-h-screen bg-white pb-20 px-4 sm:px-8 lg:px-16"
          style={{ paddingTop: '96px' }}
        >
          <div className="max-w-[1280px] mx-auto">
            <div className="mb-10 lg:mb-14">
              <p className="font-league-spartan text-[11px] tracking-[0.35em] uppercase text-enunas-gray-medium mb-3">
                Mein Konto
              </p>
              <h1 className="font-cormorant text-[30px] sm:text-4xl lg:text-5xl font-light text-enunas-black leading-tight mb-2">
                Willkommen.
              </h1>
              <p className="font-cormorant italic text-base sm:text-lg lg:text-xl text-enunas-gray-dark">
                Melde dich an oder erstelle ein Konto.
              </p>
            </div>
            <AuthGate onSuccess={() => {}} />
          </div>
        </div>
        <Footer />
      </>
    )
  }

  return (
    <>
      <Navbar />

      <div
        className="min-h-screen bg-white pb-20 px-4 sm:px-8 lg:px-16"
        style={{ paddingTop: '96px' }}
      >
        <div className="max-w-[1280px] mx-auto">

          {/* Page header */}
          <div className="mb-10 lg:mb-14">
            <p className="font-league-spartan text-[11px] tracking-[0.35em] uppercase text-enunas-gray-medium mb-3 animate-fade-in">
              Mein Konto
            </p>
            <h1
              className="font-cormorant text-4xl lg:text-5xl font-light text-enunas-black leading-tight mb-2 animate-fade-in-up"
              style={{ animationDelay: '100ms' }}
            >
              {isLoading ? 'Willkommen.' : greetingName ? `Guten Tag, ${greetingName}.` : 'Mein Konto.'}
            </h1>
            <p
              className="font-cormorant italic text-lg lg:text-xl text-enunas-gray-dark animate-fade-in-up"
              style={{ animationDelay: '200ms' }}
            >
              Schön, dass du wieder da bist.
            </p>
          </div>

          {/* Layout: sidebar + content */}
          <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-10 lg:gap-12">
            <AccountSidebar active={activeSection} onChange={(s) => { setFocusReturn(null); setFocusOrder(null); setActiveSection(s) }} />

            {/* min-w-0: lets the order filter row scroll inside the column instead of widening it. */}
            <div className="min-w-0">
              {/* Section heading for non-overview sections */}
              {activeSection !== 'uebersicht' && (
                <div className="mb-8 pb-6 border-b border-enunas-gray-light md:hidden">
                  <p className="font-league-spartan text-[11px] tracking-[0.35em] uppercase text-enunas-gray-medium">
                    {SECTION_TITLES[activeSection]}
                  </p>
                </div>
              )}

              {activeSection === 'uebersicht' && (
                <>
                  <ReturnReminder
                    returns={awaitingShipment}
                    onOpen={(returnNumber) => { setFocusReturn(returnNumber); setActiveSection('bestellungen') }}
                  />
                  <StatCards
                    ordersCount={customer?.totalOrders ?? 0}
                    wishlistCount={wishlistItems.length}
                    totalSpent={customer?.totalSpent}
                  />
                  {lastOrder !== undefined && (
                    <RecentOrder
                      order={lastOrder}
                      onSeeAll={() => setActiveSection('bestellungen')}
                    />
                  )}
                  <WishlistPreview items={wishlistItems} />
                </>
              )}

              {activeSection === 'bestellungen'  && <Bestellungen focusReturn={focusReturn} focusOrder={focusOrder} />}
              {activeSection === 'wunschliste'   && <WishlistPreview items={wishlistItems} />}
              {activeSection === 'adressen'      && <Adressen />}
              {activeSection === 'einstellungen' && <Einstellungen />}
            </div>
          </div>
        </div>
      </div>

      <Footer />
    </>
  )
}
