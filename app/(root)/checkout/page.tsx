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
import PaymentChoice, { type PaymentChoiceId } from './components/PaymentChoice'
import OrderNotice, { type OrderPrice } from './components/OrderNotice'
import ItemFacts from './components/ItemFacts'
import RetryLink from '@/components/RetryLink'
import DiscountField, { type CouponMessage } from './components/DiscountField'
import { orderApi, FetchError, type OrderPreviewResponseDto } from '@/lib/api'
import { canUseApplePay, startApplePay } from '@/lib/applePay'
import { useBrandProfiles, useShippingEstimate } from '@/hooks/useBrandShipping'
import { useProductMaterials } from '@/hooks/use-product-materials'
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
const TOTAL_PENDING = 'Der Gesamtbetrag wird noch berechnet. Bitte einen Moment.'
const DELIVERY_PENDING = 'Die Lieferzeit wird noch geladen. Bitte einen Moment.'

/** Why an order cannot be priced or placed. */
function orderErrorMessage(err: unknown): string {
  if (!(err instanceof FetchError)) return 'Ein Fehler ist aufgetreten. Bitte versuchen Sie es erneut.'
  const notReleased = err.status === 409 && /not yet released/i.test(err.serverMessage ?? err.message)
  return notReleased
    ? 'Ein Artikel in deinem Warenkorb ist noch nicht erhältlich (Coming Soon). Bitte entferne ihn, um fortzufahren.'
    : err.message
}

export default function CheckoutPage() {
  const { cartItems, itemCount, totalPrice } = useCart()
  const { isAuthenticated, isLoading: authLoading, user } = useAuth()

  // Client-side estimate — shown instantly, before a shipping address exists to price against.
  // Superseded by the live `preview` below the moment the backend can actually answer.
  const { total: shippingCost } = useShippingEstimate(cartItems)
  const brandProfiles = useBrandProfiles(cartItems.map((item) => item.brand))
  const materials = useProductMaterials(cartItems.map((item) => item.productId))

  const [email, setEmail] = useState(user?.email ?? '')
  const [addressSelection, setAddressSelection] = useState<AddressSelection | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [paymentMethod, setPaymentMethod] = useState<PaymentChoiceId>('mollie')
  const [promoCode, setPromoCode] = useState('')
  const [couponInput, setCouponInput] = useState('')
  const [couponMessage, setCouponMessage] = useState<CouponMessage | null>(null)
  const [authModalOpen, setAuthModalOpen] = useState(false)
  // Open from the start: on a phone it sits directly above the order button and holds what the
  // customer must see before ordering (material, delivery time, price).
  const [summaryOpen, setSummaryOpen] = useState(true)
  const [topSummaryOpen, setTopSummaryOpen] = useState(false)
  const [latestPreview, setPreview] = useState<OrderPreviewResponseDto | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  // The request the preview above answers: only a total priced for exactly this order may be ordered.
  const [previewKey, setPreviewKey] = useState('')
  const [previewFailure, setPreviewFailure] = useState<{ key: string; reason: string } | null>(null)
  const [previewRetry, setPreviewRetry] = useState(0)
  // An order was tried before price and delivery time were known: say what it waits for.
  const [orderedTooEarly, setOrderedTooEarly] = useState(false)
  const [applePayAvailable, setApplePayAvailable] = useState(false)
  // The card may have been charged: shown next to a link to the orders, never with "try again".
  const [paymentUnclear, setPaymentUnclear] = useState<string | null>(null)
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
        setPreviewFailure(null)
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
        const couponReason = promoCode.trim()
          ? couponErrorMessage(err instanceof FetchError ? err.status : undefined)
          : null
        setPreviewFailure({ key: JSON.stringify(request), reason: couponReason ?? orderErrorMessage(err) })
        if (couponReason) setCouponMessage({ type: 'info', text: couponReason })
      } finally {
        if (!cancelled) setPreviewLoading(false)
      }
    }, 400)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
    // cartItems is compared by identity via CartContext's own state updates (add/remove/qty
    // change all produce a new array), so it's safe to depend on directly here. A guest's preview is
    // refused, so signing in asks again.
  }, [cartItems, addressSelection, promoCode, upsellOfferId, rejectOffer, isAuthenticated, previewRetry])

  const displaySubtotal = preview?.subtotal ?? totalPrice
  const displayShippingTotal = preview?.shippingTotal ?? shippingCost
  const displayDiscount = preview?.discountAmount ?? 0
  const offerDiscount = preview?.upsellDiscountAmount ?? 0
  // No discount is estimated client-side: only a preview can discount an order.
  const displayTotal = preview?.total ?? totalPrice + shippingCost

  const orderKey = isAuthenticated && addressSelection && cartItems.every((item) => item.defaultListingId)
    ? JSON.stringify(buildOrderRequest(cartItems, addressSelection, promoCode, upsellOfferId))
    : null
  const orderPrice: OrderPrice =
    orderKey === null ? { kind: 'estimate', total: displayTotal }
    : previewLoading ? { kind: 'loading' }
    : preview && previewKey === orderKey ? { kind: 'final', total: preview.total }
    : previewFailure?.key === orderKey ? { kind: 'failed', reason: previewFailure.reason }
    : { kind: 'loading' }

  const profiles = Object.values(brandProfiles.byBrand)
  const deliveryFailed = profiles.some((profile) => profile.kind === 'failed')
  const deliveryKnown = profiles.every((profile) => profile.kind === 'loaded')

  function retryPrice() {
    setPreviewFailure(null)
    setPreviewRetry((n) => n + 1)
  }

  const waitingFor =
    !orderedTooEarly || deliveryFailed ? null
    : !deliveryKnown ? DELIVERY_PENDING
    : orderPrice.kind === 'loading' ? TOTAL_PENDING
    : null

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
    // The customer must have seen the true delivery time and the final total. The page names what
    // is missing; a click tries again what had failed.
    if (!deliveryKnown || orderPrice.kind !== 'final') {
      setError(null)
      setOrderedTooEarly(true)
      if (deliveryFailed) brandProfiles.retry()
      if (orderPrice.kind === 'failed') retryPrice()
      return null
    }
    setOrderedTooEarly(false)
    return addressSelection
  }

  function showOrderError(err: unknown) {
    // 422 with an offer: no order was created. Show why, and re-price without the offer.
    if (upsellOfferId != null && err instanceof FetchError && err.status === 422) {
      setError(err.serverMessage ?? err.message)
      removeOffer()
      return
    }
    setError(orderErrorMessage(err))
  }

  // Without a method the backend opens Mollie's own list: card, bank transfer and the rest.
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
    // Enter in a form field: with Apple Pay chosen only Apple's own button may order.
    if (paymentMethod === 'apple-pay') return
    placeOrder(paymentMethod === 'paypal' ? 'PAYPAL' : undefined)
  }

  // No await before startApplePay: Safari only opens the sheet directly from the click.
  function handleApplePayClick() {
    const address = readyAddress()
    if (!address) return
    // readyAddress lets only a final price through.
    if (!preview) return
    const request = buildOrderRequest(cartItems, address, promoCode, upsellOfferId)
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
            <ItemFacts
              name={item.name}
              productPath={item.productPath}
              material={materials.byProduct[item.productId] ?? { kind: 'loading' }}
              onRetryMaterial={() => materials.retry(item.productId)}
              shipping={brandProfiles.byBrand[item.brand]}
              onRetryShipping={brandProfiles.retry}
            />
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
        <span>{orderPrice.kind === 'final' ? 'Gesamt' : 'Gesamt (voraussichtlich)'}</span>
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

  // Shown twice: below the form on large screens, below the summary on smaller ones.
  const orderArea = (
    <>
      <OrderNotice price={orderPrice} onRetryPrice={retryPrice} />
      {deliveryFailed && (
        <p role="alert" className="font-league-spartan text-xs leading-relaxed text-enunas-error">
          Wir konnten die Lieferzeit nicht laden. Bestellen kannst du, sobald sie bei jedem Artikel steht.
          Klappt es nicht, schreib uns an{' '}
          <a href="mailto:info@enunas.com" className="underline hover:no-underline">info@enunas.com</a>.{' '}
          <RetryLink label="Lieferzeit erneut laden" onClick={brandProfiles.retry} />
        </p>
      )}
      {waitingFor && <p role="status" className="font-league-spartan text-xs text-enunas-gray-dark">{waitingFor}</p>}
      {paymentUnclear && (
        <p role="alert" className="font-league-spartan text-xs leading-relaxed text-enunas-error">
          {paymentUnclear}{' '}
          <Link href="/account" className="underline hover:no-underline">Meine Bestellungen</Link>
        </p>
      )}
      {error && <p role="alert" className="font-league-spartan text-xs text-enunas-error">{error}</p>}
      {paymentMethod === 'apple-pay' ? (
        // Apple draws this button itself, with the words "Kaufen mit"; its guidelines rule out a home-made one.
        <button
          type="button"
          lang="de"
          onClick={handleApplePayClick}
          disabled={loading}
          aria-label="Kaufen mit Apple Pay"
          className="apple-pay-button h-14 w-full rounded-[6px] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-enunas-purple"
        />
      ) : (
          <button
            type="submit"
            form="checkout-form"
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
      )}
    </>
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

              <PaymentChoice
                value={paymentMethod}
                onChange={(choice) => { setPaymentMethod(choice); setError(null) }}
                applePayAvailable={applePayAvailable}
                disabled={loading}
              />

              {/* Submit — hidden here on mobile/tablet; a duplicate below the order summary
                  (same form via the `form` attribute) takes over there instead, so the summary
                  a visitor is actually paying attention to comes before the button that commits
                  to it. Desktop keeps it right where the form naturally ends. */}
              <div className="hidden lg:block space-y-3">
                {orderArea}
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
              {orderArea}
            </div>

          </div>
        </div>
      </div>
      <CartFooter />
    </>
  )
}
