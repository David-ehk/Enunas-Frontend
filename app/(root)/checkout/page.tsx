'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useCart } from '@/app/context/CartContext'
import { trackBeginCheckout } from '@/lib/analyticsEvents'
import { useAuth } from '@/app/context/AuthContext'
import WarrantyNotice from '@/components/legal/WarrantyNotice'
import CheckoutNavbar from '@/app/(root)/cart/components/CheckoutNavbar'
import CartFooter from '@/app/(root)/cart/components/CartFooter'
import CheckoutAuthModal from './components/CheckoutAuthModal'
import SavedAddressSelector from './components/SavedAddressSelector'
import DiscountField, { type CouponMessage } from './components/DiscountField'
import { orderApi, FetchError, type OrderPreviewResponseDto } from '@/lib/api'
import { canUseApplePay, startApplePay } from '@/lib/applePay'
import { useShippingEstimate } from '@/hooks/useBrandShipping'
import { buildOrderRequest } from '@/lib/orderRequest'
import { currentPreview } from '@/lib/upsellOffer'
import { useAppliedOffer } from '@/hooks/use-applied-offer'
import type { AddressSelection } from '@/lib/address'
import { rememberChargedCheckout, rememberPendingCheckout } from '@/lib/paymentOutcome'
import { couponErrorMessage } from '@/lib/api/errorCopy'
import { formatEuro } from '@/lib/format'
import type { ShippingCalculationMethod } from '@/types/api'

const SHIPPING_METHOD_LABEL: Record<ShippingCalculationMethod, string> = {
  GLOBAL_DEFAULT: 'Standard',
  BRAND_FLAT_RATE: 'Pauschale',
  BRAND_FREE_SHIPPING: 'Kostenlos',
  BRAND_FREE_SHIPPING_THRESHOLD: 'Kostenlos',
}

// The backend may add methods before the UI knows them; those get a generic label.
const shippingMethodLabel = (method: string): string =>
  SHIPPING_METHOD_LABEL[method as ShippingCalculationMethod] ?? 'Versand'

const ADDRESS_REQUIRED_ERROR = 'Bitte wähle oder gib eine Lieferadresse ein.'
const TOTAL_PENDING_ERROR = 'Der Gesamtbetrag wird noch berechnet. Bitte einen Moment.'

export default function CheckoutPage() {
  const { cartItems, itemCount, totalPrice } = useCart()
  const { isAuthenticated, isLoading: authLoading, user } = useAuth()

  // Client-side estimate — shown instantly, before a shipping address exists to price against.
  // Superseded by the live `preview` below the moment the backend can actually answer.
  const { total: shippingCost } = useShippingEstimate(cartItems)

  const [email, setEmail] = useState(user?.email ?? '')
  const [addressSelection, setAddressSelection] = useState<AddressSelection | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [paymentMethod, setPaymentMethod] = useState<'paypal' | 'applepay' | 'klarna' | 'card'>('paypal')
  const [promoCode, setPromoCode] = useState('')
  const [couponInput, setCouponInput] = useState('')
  const [couponMessage, setCouponMessage] = useState<CouponMessage | null>(null)
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [summaryOpen, setSummaryOpen] = useState(false)
  const [topSummaryOpen, setTopSummaryOpen] = useState(false)
  const [latestPreview, setPreview] = useState<OrderPreviewResponseDto | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  // The request the preview above answers: Apple Pay may only show a total priced for this cart.
  const [previewKey, setPreviewKey] = useState('')
  const [applePayAvailable, setApplePayAvailable] = useState(false)
  // The card may have been charged: shown next to a link to the orders, never with "try again".
  const [paymentUnclear, setPaymentUnclear] = useState<string | null>(null)
  // Errors belong next to the buttons that caused them; on a phone the two are a screen apart.
  const [errorAtExpress, setErrorAtExpress] = useState(false)
  // One cart must not create two orders, also between a click and the next render.
  const paying = useRef(false)
  const [focusCouponSignal, setFocusCouponSignal] = useState(0)
  const [openAddressFormSignal, setOpenAddressFormSignal] = useState(0)
  // The post-purchase offer accepted on /angebot.
  const {
    offerId: upsellOfferId,
    error: offerError,
    remove: removeOffer,
    reject: rejectOffer,
    dismissError: dismissOfferError,
  } = useAppliedOffer()
  const preview = currentPreview(latestPreview, upsellOfferId)
  const couponInputRef = useRef<HTMLInputElement>(null)
  const topCouponRef = useRef<HTMLInputElement>(null)
  const signInNoticeRef = useRef<HTMLDivElement>(null)
  const addressSectionRef = useRef<HTMLElement>(null)

  const checkoutTracked = useRef(false)
  useEffect(() => {
    // Once per visit, as soon as the cart has loaded.
    if (checkoutTracked.current || itemCount === 0) return
    checkoutTracked.current = true
    trackBeginCheckout(totalPrice, itemCount)
  }, [itemCount, totalPrice])

  useEffect(() => {
    // Prefill the email field from the signed-in user when it becomes available.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (user?.email) setEmail(user.email)
  }, [user?.email])

  // POST /orders/preview runs the exact same pricing pipeline as order creation, so once an
  // address is on file this is the authoritative source for shipping/discount/total — it
  // supersedes the client-side estimates above, and it is what confirms or rejects a discount
  // code or the offer.
  useEffect(() => {
    if (!addressSelection || cartItems.length === 0 || cartItems.some((item) => !item.defaultListingId)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPreview(null)
      return
    }
    let cancelled = false
    const timer = setTimeout(async () => {
      setPreviewLoading(true)
      const request = buildOrderRequest(cartItems, addressSelection, promoCode, upsellOfferId)
      try {
        const res = await orderApi.preview(request)
        if (cancelled) return
        if (upsellOfferId != null && res.upsellError) {
          // The figures exclude the discount. Dropping the offer re-runs this preview without it.
          rejectOffer(res.upsellError)
          setSummaryOpen(true)
        }
        setPreview(res)
        setPreviewKey(JSON.stringify(request))
        if (promoCode.trim()) {
          setCouponMessage(
            res.discountAmount
              ? { type: 'success', text: `✓ Rabatt angewendet (−${formatEuro(res.discountAmount)})` }
              : { type: 'info', text: 'Für diesen Code gilt kein Rabatt.' }
          )
        }
      } catch (err) {
        if (cancelled) return
        setPreview(null)
        if (promoCode.trim()) {
          setCouponMessage({
            type: 'info',
            text: couponErrorMessage(err instanceof FetchError ? err.status : undefined),
          })
          // A refused code must not go into the order, it would be refused there again.
          if (err instanceof FetchError && err.status >= 400 && err.status < 500) setPromoCode('')
        }
      } finally {
        if (!cancelled) setPreviewLoading(false)
      }
    }, 400)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
    // cartItems is compared by identity via CartContext's own state updates (add/remove/qty
    // change all produce a new array), so it's safe to depend on directly here.
  }, [cartItems, addressSelection, promoCode, upsellOfferId, rejectOffer])

  const displaySubtotal = preview?.subtotal ?? totalPrice
  const displayShippingTotal = preview?.shippingTotal ?? shippingCost
  const displayDiscount = preview?.discountAmount ?? 0
  const offerDiscount = preview?.upsellDiscountAmount ?? 0
  // No discount is estimated client-side: only a preview can discount an order.
  const displayTotal = preview?.total ?? totalPrice + shippingCost

  // "Rabatt hinzufügen" opens the (possibly still-collapsed) order summary accordion and jumps
  // straight to the coupon field — the signal counter (rather than watching summaryOpen itself)
  // means clicking it again while already open still re-focuses/re-scrolls, and the effect only
  // ever runs after the coupon input has actually mounted for this click.
  function handleAddDiscountClick() {
    setSummaryOpen(true)
    setFocusCouponSignal((s) => s + 1)
  }

  useEffect(() => {
    if (focusCouponSignal === 0) return
    const frame = requestAnimationFrame(() => {
      // The open top summary's field if there is one, so the page does not jump away from it.
      const input = topCouponRef.current ?? couponInputRef.current
      input?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      input?.focus()
    })
    return () => cancelAnimationFrame(frame)
  }, [focusCouponSignal])

  function handleApplyCoupon(e: React.FormEvent) {
    e.preventDefault()
    const code = couponInput.trim()
    setPromoCode(code)
    // The customer has moved on from a rejected offer.
    dismissOfferError()
    if (!code) {
      setCouponMessage(null)
    } else if (addressSelection) {
      // The preview effect above re-runs on this promoCode change and will replace this with
      // the backend-confirmed result (success, no-discount, or a real invalid-code error).
      setCouponMessage({ type: 'info', text: 'Wird geprüft…' })
    } else {
      setCouponMessage({ type: 'info', text: 'Wird bei der Bestellung geprüft.' })
    }
  }

  // Fires on the submit buttons' own click, ahead of the browser's native constraint validation
  // (Kontakt's e-mail field is genuinely `required` and must stay that way — see CheckoutAddressForm
  // for why the address fields underneath deliberately are not). Without this, an unauthenticated
  // guest who also hasn't typed an e-mail yet would get the browser's native "fill this field"
  // tooltip on Kontakt instead of the sign-in modal — auth has to win first, regardless of what's
  // filled in below it. Native validation (and, after that, the address check in handleSubmit)
  // only gets a chance to run once this lets the click through.
  function handleSubmitClick(e: React.MouseEvent<HTMLButtonElement>) {
    if (!isAuthenticated) {
      e.preventDefault()
      setAuthModalOpen(true)
    }
  }

  useEffect(() => {
    // Only known in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setApplePayAvailable(canUseApplePay())
    // Back from PayPal or Mollie may restore this page as it was left, with the buttons locked.
    const unlock = (e: PageTransitionEvent) => {
      if (!e.persisted) return
      paying.current = false
      setLoading(false)
    }
    window.addEventListener('pageshow', unlock)
    return () => window.removeEventListener('pageshow', unlock)
  }, [])

  function lock() {
    paying.current = true
    setError(null)
    setPaymentUnclear(null)
    setLoading(true)
  }

  function unlock() {
    paying.current = false
    setLoading(false)
  }

  /** What every pay button needs first. Says why when it is missing. */
  function readyAddress(): AddressSelection | null {
    if (paying.current) return null
    if (!isAuthenticated) {
      setAuthModalOpen(true)
      return null
    }
    if (!addressSelection) {
      setError(ADDRESS_REQUIRED_ERROR)
      addressSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      setOpenAddressFormSignal((s) => s + 1)
      return null
    }
    const missingListing = cartItems.find((item) => !item.defaultListingId)
    if (missingListing) {
      setError(
        `"${missingListing.name}" kann nicht bestellt werden — bitte entferne es und füge es erneut hinzu.`
      )
      return null
    }
    return addressSelection
  }

  function showOrderError(err: unknown) {
    // 422 with an offer: no order was created. Show why, and re-price without the offer.
    if (upsellOfferId != null && err instanceof FetchError && err.status === 422) {
      setError(err.serverMessage ?? err.message)
      removeOffer()
      return
    }
    const notReleased =
      err instanceof FetchError &&
      err.status === 409 &&
      /not yet released/i.test(err.serverMessage ?? err.message)
    setError(
      notReleased
        ? 'Ein Artikel in deinem Warenkorb ist noch nicht erhältlich (Coming Soon). Bitte entferne ihn, um fortzufahren.'
        : err instanceof FetchError
        ? err.message
        : 'Ein Fehler ist aufgetreten. Bitte versuchen Sie es erneut.'
    )
  }

  // Without a method the backend opens Mollie's own list: card, Klarna and the rest.
  async function placeOrder(method?: 'PAYPAL') {
    const address = readyAddress()
    if (!address) return
    lock()
    try {
      // Exactly one of savedAddressId / shippingAddress — never both, never neither. See
      // docs/superpowers/specs/2026-08-05-checkout-address-design.md §2.
      const order = await orderApi.create({
        ...buildOrderRequest(cartItems, address, promoCode, upsellOfferId),
        ...(method && { paymentMethod: method }),
      })

      if (!order.checkoutUrl) {
        setError('Kein Zahlungslink erhalten. Bitte versuche es erneut.')
        unlock()
        return
      }

      // The cart is NOT cleared here: Mollie returns the customer after a failed or cancelled
      // payment too. The confirmation page clears it once this exact order is confirmed paid.
      rememberPendingCheckout(order.orderNumber ?? String(order.id))
      window.location.href = order.checkoutUrl
    } catch (err) {
      showOrderError(err)
      unlock()
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErrorAtExpress(false)
    placeOrder()
  }

  // The wallet buttons are type="button" so that Enter in a form field never picks a wallet.
  function handlePayPalClick(form: HTMLFormElement | null) {
    // Same field checks the submit button gets from the browser; auth still comes first.
    if (isAuthenticated && form && !form.reportValidity()) return
    setErrorAtExpress(true)
    placeOrder('PAYPAL')
  }

  // No await before startApplePay: Safari only opens the sheet directly from the click.
  function handleApplePayClick() {
    setErrorAtExpress(true)
    const address = readyAddress()
    if (!address) return
    const request = buildOrderRequest(cartItems, address, promoCode, upsellOfferId)
    if (!preview || previewLoading || previewKey !== JSON.stringify(request)) {
      setError(TOTAL_PENDING_ERROR)
      return
    }
    lock()
    startApplePay({
      amount: preview.total,
      currency: preview.currency,
      validateMerchant: (url) => orderApi.applePaySession(url),
      pay: (applePayPaymentToken) =>
        orderApi.create({ ...request, paymentMethod: 'APPLE_PAY', applePayPaymentToken }),
      onSuccess: (order) => {
        const orderNumber = order.orderNumber ?? String(order.id)
        rememberPendingCheckout(orderNumber)
        rememberChargedCheckout(orderNumber)
        window.location.href = `/orders/${encodeURIComponent(orderNumber)}/confirmation`
      },
      onFailure: (failure) => {
        if (failure.unclear) setPaymentUnclear(failure.message)
        else if (failure.message) setError(failure.message)
        else showOrderError(failure.error)
        unlock()
      },
      onCancel: unlock,
    })
  }

  const inputClass =
    'w-full border border-enunas-gray-light px-4 py-3 font-league-spartan text-sm text-enunas-black bg-white focus:outline-none focus:border-enunas-purple transition-colors duration-200'

  // Not passed to the submit button's `disabled` attribute — a natively disabled button never
  // fires a click, so it couldn't scroll to the reason. The real gate (and the scroll-to-reason,
  // e.g. to the login) lives in handleSubmit above. The button always looks clickable, even while
  // the visitor still has to log in or pick an address, so nobody is put off pressing it; it only
  // dims while an order is actually being submitted.
  const submitButtonClass =
    'group relative w-full overflow-hidden bg-enunas-purple text-white py-5 transition-colors duration-300 ease-out-expo' +
    (loading ? ' opacity-60 cursor-not-allowed' : ' cursor-pointer hover:bg-enunas-purple-dark')

  if (cartItems.length === 0) {
    return (
      <>
        <CheckoutNavbar />
        <div className="min-h-screen pb-20 flex items-center justify-center px-4" style={{ paddingTop: '42px' }}>
          <div className="text-center">
            <h1
              className="text-3xl text-enunas-black font-light mb-4"
              style={{ fontFamily: 'var(--font-Cormorant-Garamond)' }}
            >
              Ihr Warenkorb ist leer
            </h1>
            <Link
              href="/bekleidung"
              className="group relative inline-block overflow-hidden bg-enunas-purple text-white px-8 py-4 hover:bg-enunas-purple-dark transition-colors duration-300 ease-out-expo"
            >
              <span className="absolute left-1/2 -translate-x-1/2 top-[14%] w-full h-[1px] bg-white/60 transition-all duration-500 ease-out group-hover:w-[70%]" />
              <span className="relative z-10 font-cormorant text-[18px] tracking-[0.06em]">Weiter einkaufen</span>
              <span className="absolute left-1/2 -translate-x-1/2 bottom-[14%] w-full h-[1px] bg-white/60 transition-all duration-500 ease-out group-hover:w-[70%]" />
            </Link>
          </div>
        </div>
        <CartFooter />
      </>
    )
  }

  // Waits for the auth check to resolve first so an actually-logged-in visitor never flashes a
  // sign-in prompt they don't need.
  if (authLoading) {
    return (
      <>
        <CheckoutNavbar />
        <div className="min-h-screen flex items-center justify-center" style={{ paddingTop: '42px' }}>
          <div className="w-8 h-8 border-2 border-enunas-gray-light border-t-enunas-purple rounded-full animate-spin" />
        </div>
        <CartFooter />
      </>
    )
  }

  // Order creation still requires an authenticated user (guarded in handleSubmit below), but the
  // page itself is never gated behind a full-screen sign-in wall — a guest should see the same
  // order summary, address entry and payment options everyone else does, and only discover they
  // need to sign in via the notice at the top, not by being blocked outright. Cart items already
  // live in CartContext/localStorage, so nothing is lost while they log in or register inline.
  // Items and totals, shown by both order summaries.
  const summaryBreakdown = (
    <>
    {/* Items */}
    <div className="space-y-5 mb-6">
      {cartItems.map(item => (
        <div key={item.id} className="flex gap-3 items-start">
          <div className="relative w-16 h-20 flex-shrink-0 bg-white border border-enunas-gray-light">
            {item.image && (
              <Image
                src={item.image}
                alt={item.name}
                fill
                className="object-cover"
              />
            )}
            <span className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-enunas-purple text-white text-[10px] flex items-center justify-center leading-none">
              {item.quantity}
            </span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-league-spartan text-[10px] text-enunas-gray-medium uppercase tracking-[0.05em] mb-0.5">
              {item.brand}
            </p>
            <p className="font-league-spartan text-xs text-enunas-black leading-snug">
              {item.name}
            </p>
            <p className="font-league-spartan text-[10px] text-enunas-gray-medium mt-1">
              Größe: {item.size}
              {item.color && ` · ${item.color.name}`}
            </p>
          </div>
          <p className="font-league-spartan text-xs text-enunas-black flex-shrink-0">
            {formatEuro(item.price * item.quantity)}
          </p>
        </div>
      ))}
    </div>

    {/* Totals — once `preview` has loaded (POST /orders/preview, requires a
        chosen shipping address) these are the backend-authoritative numbers,
        guaranteed to match what order creation actually charges. Until then,
        the client-side estimate from lib/pricing.ts is shown instead. */}
    <div className="border-t border-enunas-gray-light pt-4 space-y-2">
      <div className="flex justify-between font-league-spartan text-xs text-enunas-gray-medium">
        <span>Zwischensumme</span>
        <span>{formatEuro(displaySubtotal)}</span>
      </div>

      {preview?.shippingBreakdown && preview.shippingBreakdown.length > 0 ? (
        preview.shippingBreakdown.map((line) => (
          <div key={line.brandId} className="flex justify-between font-league-spartan text-xs text-enunas-gray-medium">
            <span>
              Versand — {line.brandName}
              <span className="text-enunas-gray-medium/70"> · {shippingMethodLabel(line.calculationMethod)}</span>
            </span>
            <span>{line.amount === 0 ? 'Kostenlos' : formatEuro(line.amount)}</span>
          </div>
        ))
      ) : (
        <div className="flex justify-between font-league-spartan text-xs text-enunas-gray-medium">
          <span>Versand{previewLoading ? ' …' : ''}</span>
          <span>{displayShippingTotal === 0 ? 'Kostenlos' : formatEuro(displayShippingTotal)}</span>
        </div>
      )}

      {displayDiscount > 0 && (
        <div className="flex justify-between font-league-spartan text-xs text-enunas-success">
          <span>
            {offerDiscount > 0
              ? 'Exklusiv-Rabatt (-10 %)'
              : preview?.discountCode ? `Rabatt (${preview.discountCode})` : 'Rabatt'}
          </span>
          <span>−{formatEuro(offerDiscount > 0 ? offerDiscount : displayDiscount)}</span>
        </div>
      )}
      <div className="flex justify-between font-league-spartan text-sm text-enunas-black pt-3 border-t border-enunas-gray-light">
        <span>Gesamt</span>
        <span>{formatEuro(displayTotal)}</span>
      </div>
      <p className="font-league-spartan text-[10px] text-enunas-gray-medium">
        inkl. MwSt.
      </p>
      <div className="text-center"><WarrantyNotice /></div>
    </div>
    </>
  )

  // Shown in both summaries; they share the typed code, only the input's ref differs.
  const discountField = (inputRef: React.RefObject<HTMLInputElement | null>) => (
    <DiscountField
      offerApplied={upsellOfferId != null}
      offerDiscounted={offerDiscount > 0}
      offerError={offerError}
      onRemoveOffer={removeOffer}
      inputRef={inputRef}
      value={couponInput}
      onChange={value => {
        setCouponInput(value)
        // An emptied field removes the code from the order too — otherwise a
        // rejected code keeps being sent and blocks payment.
        if (!value.trim()) { setPromoCode(''); setCouponMessage(null) }
      }}
      onApply={handleApplyCoupon}
      message={couponMessage}
    />
  )

  return (
    <>
      <CheckoutNavbar />
      {/* CheckoutNavbar is fixed and renders at 49px tall (py-2 + its text-2xl logo line +
          border-b) — this padding-top has to clear that or the breadcrumb below sits under it. */}
      <div className="min-h-screen pb-20 px-4 sm:px-8 lg:px-16 bg-white" style={{ paddingTop: '60px' }}>
        <div className="max-w-6xl mx-auto">

          {/* Breadcrumb + heading */}
          <div className="mb-4 md:mb-10">
            <p className="font-league-spartan text-[10px] uppercase tracking-[0.2em] text-enunas-gray-medium mb-3">
              <Link href="/cart" className="hover:text-enunas-black transition-colors duration-200">
                Warenkorb
              </Link>
              <span className="mx-2">/</span>
              <span className="text-enunas-black">Kasse</span>
            </p>
            <h1 className="sr-only">Kasse</h1>
          </div>

          {/* Non-blocking sign-in notice — guests see the full checkout page (summary, address,
              payment) below just like everyone else, and only discover here that placing the
              order needs an account, instead of being walled off from the page outright. The
              actual sign-in/register form opens in CheckoutAuthModal, not inline. */}
          {!isAuthenticated && (
            <div ref={signInNoticeRef} className="mb-6 md:mb-10 flex items-center gap-3 border-l-2 border-enunas-purple bg-enunas-purple-muted px-4 py-2.5">
              <p className="font-league-spartan text-[11px] text-enunas-black">
                Für die Bestellung ist eine Anmeldung erforderlich.
              </p>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="flex-shrink-0 font-league-spartan text-[11px] uppercase tracking-[0.15em] text-enunas-purple underline hover:no-underline transition-colors duration-200"
              >
                Jetzt anmelden
              </button>
            </div>
          )}

          <CheckoutAuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-5 md:gap-12 lg:gap-16">

            {/* Short summary above the form, below lg only. The full one stays further down. */}
            <div className="relative lg:hidden bg-enunas-off-white -mx-4 sm:-mx-8 px-4 sm:px-8 py-2">
              {/* The two hairlines of the buttons, in purple so they show on beige. */}
              <span aria-hidden className="absolute left-0 top-[6px] h-px w-full bg-enunas-purple/30" />
              <span aria-hidden className="absolute left-0 bottom-[6px] h-px w-full bg-enunas-purple/30" />
              <button
                type="button"
                onClick={() => setTopSummaryOpen((open) => !open)}
                aria-expanded={topSummaryOpen}
                aria-controls="order-summary-top"
                className="w-full flex items-center justify-between gap-4 py-3 cursor-pointer"
              >
                <span className="flex items-center gap-2 font-cormorant text-[18px] tracking-[0.06em] text-enunas-black">
                  Bestellübersicht
                  <svg
                    width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
                    className={`text-enunas-gray-medium transition-transform duration-300 ease-out-expo motion-reduce:transition-none ${topSummaryOpen ? 'rotate-180' : ''}`}
                  >
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </span>
                <span className="font-league-spartan text-[16px] md:text-[21px] font-light text-enunas-gray-dark tabular-nums">
                  {formatEuro(displayTotal)}
                </span>
              </button>
              {topSummaryOpen && (
                <div id="order-summary-top" className="pt-4 pb-3 animate-fade-in motion-reduce:animate-none">
                  {summaryBreakdown}
                  {discountField(topCouponRef)}
                </div>
              )}
            </div>

            {/* ── Left: form ──────────────────────────────── */}
            <form id="checkout-form" onSubmit={handleSubmit} className="lg:col-span-3 flex flex-col gap-10">

              {/* Express checkout */}
              <section aria-labelledby="express-heading">
                <h2 id="express-heading" className="font-league-spartan text-xs uppercase tracking-[0.15em] text-enunas-gray-medium text-center mb-4">
                  Express-Checkout
                </h2>
                <div className={`grid gap-3 ${applePayAvailable ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  {applePayAvailable && (
                    // Apple draws this button itself; its guidelines rule out a home-made one.
                    <button
                      type="button"
                      lang="de"
                      onClick={handleApplePayClick}
                      disabled={loading}
                      aria-label="Mit Apple Pay bezahlen"
                      className="apple-pay-button h-14 w-full rounded-[6px] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-enunas-purple"
                    />
                  )}
                  <button
                    type="button"
                    onClick={(e) => handlePayPalClick(e.currentTarget.form)}
                    disabled={loading}
                    aria-label="Mit PayPal bezahlen"
                    className="flex h-14 items-center justify-center rounded-[6px] bg-[#FFC439] cursor-pointer transition-[opacity,transform] duration-300 ease-out-expo hover:opacity-85 active:scale-[0.98] motion-reduce:active:scale-100 disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-enunas-purple"
                  >
                    <Image src="/assets/icons/payment/paypal-mark.svg" alt="" width={83} height={22} />
                  </button>
                </div>
                {paymentUnclear && (
                  <p role="alert" className="mt-4 text-center font-league-spartan text-xs leading-relaxed text-enunas-error">
                    {paymentUnclear}{' '}
                    <Link href="/account" className="underline hover:no-underline">Meine Bestellungen</Link>
                  </p>
                )}
                {error && errorAtExpress && (
                  <p role="alert" className="mt-4 text-center font-league-spartan text-xs text-enunas-error">{error}</p>
                )}
                <div className="flex items-center gap-4 mt-8" role="separator">
                  <span className="h-px flex-1 bg-enunas-gray-light" />
                  <span className="font-league-spartan text-[11px] uppercase tracking-[0.15em] text-enunas-gray-medium">Oder</span>
                  <span className="h-px flex-1 bg-enunas-gray-light" />
                </div>
              </section>

              {/* Contact */}
              <section>
                <h2 className="font-league-spartan text-xs uppercase tracking-[0.15em] text-enunas-gray-medium mb-4">
                  Kontakt
                </h2>
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  placeholder="E-Mail-Adresse"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                  className={inputClass}
                />
              </section>

              {/* Shipping address */}
              <section ref={addressSectionRef}>
                <h2 className="font-league-spartan text-xs uppercase tracking-[0.15em] text-enunas-gray-medium mb-4">
                  Lieferadresse
                </h2>
                <SavedAddressSelector
                  onChange={(selection) => {
                    setAddressSelection(selection)
                    // The "no address" error is answered the moment one is chosen — leave any other error.
                    if (selection) setError((prev) => (prev === ADDRESS_REQUIRED_ERROR ? null : prev))
                  }}
                  isAuthenticated={isAuthenticated}
                  openFormSignal={openAddressFormSignal}
                />
              </section>

              {/* Payment method — hidden for now. Mollie's own hosted checkout is where a
                  payment method actually gets chosen; this selector only duplicated that
                  choice client-side without feeding it anywhere. Left in place, disabled,
                  in case a client-side selector is wanted again later. */}
              {false && (
              <section>
                <h2 className="font-league-spartan text-xs uppercase tracking-[0.15em] text-enunas-gray-medium mb-4">
                  Zahlungsmethode
                </h2>
                <div className="flex flex-col gap-3">
                  {([
                    { id: 'paypal',   label: 'PayPal',      sub: 'Schnell & sicher', icon: (
                      // PayPal: iconic overlapping double-P mark
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M6.5 20.5 8 10h5c2 0 3.5 1 3 3.5-.4 2-2 3.5-4 3.5H10l-1 7.5" />
                        <path d="M9.5 13.5h1c2 0 4-1.5 4.5-4C15.5 7 14 5.5 12 5.5H8L6.5 14" />
                      </svg>
                    )},
                    { id: 'applepay', label: 'Apple Pay',   sub: 'Mit Face ID & Touch ID', icon: (
                      // Apple Pay: Apple logo silhouette — leaf + apple body with bite
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 6.5c.6-1.2 1.8-2 3-2-.1 1.2-.7 2.2-1.5 2.8-.8.6-1.9.8-2.8.5" />
                        <path d="M8.5 8.5C7 8.5 5.5 9.5 4.8 11 3.5 13.2 4 17 5.8 19.2c.8 1 1.7 2 3 2 1 0 1.5-.6 2.7-.6 1.2 0 1.7.6 2.7.6 1.3 0 2.2-1 3-2 .6-.8 1-1.7 1.2-2.5-2.4-.9-2.8-4.2-.5-5.5-1-1.7-2.7-2.7-4.4-2.7-1.2 0-2 .5-3 .5z" />
                      </svg>
                    )},
                    { id: 'klarna',   label: 'Klarna',      sub: 'Jetzt kaufen, später zahlen', icon: (
                      // Klarna: the brand's distinctive K mark with dot
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="9" y1="4" x2="9" y2="20" />
                        <path d="M9 12.5 L15.5 4" />
                        <path d="M9 12.5 L15.5 20" />
                        <circle cx="18" cy="19.5" r="1.2" fill="currentColor" stroke="none" />
                      </svg>
                    )},
                    { id: 'card',     label: 'Kreditkarte', sub: 'Visa & Mastercard', icon: (
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="2" y="5" width="20" height="14" rx="2" />
                        <path d="M2 10h20" />
                        <path d="M6 14h4" />
                      </svg>
                    )},
                  ] as const).map(({ id, label, sub, icon }) => {
                    const selected = paymentMethod === id
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setPaymentMethod(id)}
                        className="flex items-center gap-4 px-4 py-3.5 border text-left transition-colors duration-200"
                        style={{
                          borderColor: selected ? '#370E4D' : '#E8E8E8',
                          backgroundColor: selected ? 'rgba(55,14,77,0.04)' : '#ffffff',
                        }}
                      >
                        <span style={{ color: selected ? '#370E4D' : '#6B6B6B', flexShrink: 0 }}>{icon}</span>
                        <span className="flex-1">
                          <span className="block font-league-spartan text-sm text-enunas-black">{label}</span>
                          <span className="block font-league-spartan text-[11px] text-enunas-gray-medium mt-0.5">{sub}</span>
                        </span>
                        <span
                          className="w-4 h-4 rounded-full border flex items-center justify-center flex-shrink-0 transition-colors duration-200"
                          style={{ borderColor: selected ? '#370E4D' : '#E8E8E8', backgroundColor: selected ? '#370E4D' : 'transparent' }}
                        >
                          {selected && (
                            <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
                              <path d="M1.5 4L3 5.5L6.5 2" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          )}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </section>
              )}

              {/* Error */}
              {error && !errorAtExpress && (
                <p className="font-league-spartan text-xs text-enunas-error">{error}</p>
              )}

              {/* Submit — hidden here on mobile/tablet; a duplicate below the order summary
                  (same form via the `form` attribute) takes over there instead, so the summary
                  a visitor is actually paying attention to comes before the button that commits
                  to it. Desktop keeps it right where the form naturally ends. */}
              <div className="hidden lg:block space-y-3">
                <button
                  type="submit"
                  onClick={handleSubmitClick}
                  disabled={loading}
                  className={submitButtonClass}
                >
                  {/* Diagonal shimmer sweep */}
                  <span
                    className="absolute top-0 h-full w-[40%] -skew-x-12 left-[-60%] group-hover:left-[120%] transition-[left] duration-700 ease-out-expo pointer-events-none"
                    style={{ background: 'linear-gradient(100deg, transparent, rgba(255,255,255,0.2), transparent)' }}
                    aria-hidden
                  />
                  <span className="absolute left-1/2 -translate-x-1/2 top-[14%] w-full h-[1px] bg-white/60 transition-all duration-500 ease-out group-hover:w-[70%]" />
                  <span className="relative z-10 font-cormorant text-[20px] tracking-[0.06em]">{loading ? 'Bitte warten…' : 'Jetzt kaufen'}</span>
                  <span className="absolute left-1/2 -translate-x-1/2 bottom-[14%] w-full h-[1px] bg-white/60 transition-all duration-500 ease-out group-hover:w-[70%]" />
                </button>

                <p className="font-league-spartan text-[10px] text-enunas-gray-medium text-center leading-relaxed">
                  Mit Ihrer Bestellung stimmen Sie unseren{' '}
                  <Link href="/agbs" className="underline hover:no-underline">AGB</Link>
                  {' '}und der{' '}
                  <Link href="/datenschutzerklärung" className="underline hover:no-underline">
                    Datenschutzerklärung
                  </Link>{' '}zu.
                </p>
              </div>
            </form>

            {/* ── Right: order summary ──────────────────────
                Accordion (collapsed-by-default, toggle button) is phone-only (<md). From md
                up (tablet + desktop) the full summary is always shown, no toggle at all. */}
            <aside className="lg:col-span-2">
              <div className="lg:sticky lg:top-24">

                {/* Rabatt hinzufügen — standalone button above the summary block; opens the
                    accordion (if collapsed) and jumps straight to the Gutscheincode field below.
                    Phone-only (<md) — from md up the summary (and its Gutscheincode field) is
                    always expanded already, so this shortcut has nothing to do. */}
                {upsellOfferId == null && (
                <button
                  type="button"
                  onClick={handleAddDiscountClick}
                  className="md:hidden w-full flex items-center justify-center gap-1.5 font-league-spartan text-[11px] uppercase tracking-[0.15em] text-enunas-purple border border-enunas-purple py-3 mb-4 hover:bg-enunas-purple hover:text-white transition-colors duration-200"
                >
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="relative -top-px" aria-hidden="true">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                  Rabatt hinzufügen
                </button>
                )}

                <div className="relative bg-enunas-off-white p-6">
                {/* The same two hairlines as the bar above, on phones and tablets. */}
                <span aria-hidden className="lg:hidden absolute left-0 top-[6px] h-px w-full bg-enunas-purple/30" />
                <span aria-hidden className="lg:hidden absolute left-0 bottom-[6px] h-px w-full bg-enunas-purple/30" />

                {/* Collapsed state — phone only, and only while closed. This is the entire
                    collapsed view; the full breakdown below replaces it once opened instead of
                    sitting alongside it, so the total isn't shown twice at once. */}
                {!summaryOpen && (
                  <button
                    type="button"
                    onClick={() => setSummaryOpen(true)}
                    aria-expanded={false}
                    className="md:hidden w-full flex items-center justify-between gap-4"
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span className="relative w-12 h-14 flex-shrink-0 bg-white border border-enunas-gray-light">
                        {cartItems[0]?.image && (
                          <Image src={cartItems[0].image} alt={cartItems[0].name} fill className="object-cover" />
                        )}
                      </span>
                      <span className="font-league-spartan text-xs text-enunas-gray-medium text-left">
                        {itemCount} {itemCount === 1 ? 'Artikel' : 'Artikel'}
                      </span>
                    </span>
                    <span className="flex items-center gap-2 flex-shrink-0">
                      <span className="font-league-spartan text-[16px] md:text-[21px] font-light text-enunas-gray-dark tabular-nums">
                        {formatEuro(displayTotal)}
                      </span>
                      <svg
                        width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"
                        className="text-enunas-gray-medium"
                      >
                        <path d="M6 9l6 6 6-6" />
                      </svg>
                    </span>
                  </button>
                )}

                {/* Full breakdown — open on phone (toggle to collapse again), always on
                    tablet/desktop (md+) regardless of summaryOpen. */}
                <div className={`${summaryOpen ? 'block' : 'hidden'} md:block animate-fade-in`}>
                    <div className="flex items-center justify-between mb-6">
                      <h2 className="font-cormorant text-[18px] tracking-[0.06em] text-enunas-black">
                        Bestellübersicht
                      </h2>
                      <button
                        type="button"
                        onClick={() => setSummaryOpen(false)}
                        aria-label="Bestellübersicht einklappen"
                        className="md:hidden text-enunas-gray-medium hover:text-enunas-black transition-colors duration-200"
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="rotate-180">
                          <path d="M6 9l6 6 6-6" />
                        </svg>
                      </button>
                    </div>

                    {summaryBreakdown}

                    {discountField(couponInputRef)}
                </div>
                </div>
              </div>
            </aside>

            {/* Submit — mobile/tablet only, right under the order summary above. Targets the
                form by id since it lives outside it here. */}
            <div className="lg:hidden space-y-3">
              <button
                type="submit"
                form="checkout-form"
                onClick={handleSubmitClick}
                disabled={loading}
                className={submitButtonClass}
              >
                <span
                  className="absolute top-0 h-full w-[40%] -skew-x-12 left-[-60%] group-hover:left-[120%] transition-[left] duration-700 ease-out-expo pointer-events-none"
                  style={{ background: 'linear-gradient(100deg, transparent, rgba(255,255,255,0.2), transparent)' }}
                  aria-hidden
                />
                <span className="absolute left-1/2 -translate-x-1/2 top-[14%] w-full h-[1px] bg-white/60 transition-all duration-500 ease-out group-hover:w-[70%]" />
                <span className="relative z-10 font-cormorant text-[20px] tracking-[0.06em]">{loading ? 'Bitte warten…' : 'Jetzt kaufen'}</span>
                <span className="absolute left-1/2 -translate-x-1/2 bottom-[14%] w-full h-[1px] bg-white/60 transition-all duration-500 ease-out group-hover:w-[70%]" />
              </button>

              <p className="font-league-spartan text-[10px] text-enunas-gray-medium text-center leading-relaxed">
                Mit Ihrer Bestellung stimmen Sie unseren{' '}
                <Link href="/agbs" className="underline hover:no-underline">AGB</Link>
                {' '}und der{' '}
                <Link href="/datenschutzerklärung" className="underline hover:no-underline">
                  Datenschutzerklärung
                </Link>{' '}zu.
              </p>
            </div>

          </div>
        </div>
      </div>
      <CartFooter />
    </>
  )
}
