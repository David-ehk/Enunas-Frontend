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
import ExpressCheckout from './components/ExpressCheckout'
import OrderTerms from './components/OrderTerms'
import OrderBlockerNotice, { type OrderBlocker } from './components/OrderBlockerNotice'
import ItemFacts, { ItemFactsLine } from './components/ItemFacts'
import DiscountField, { type CouponMessage } from './components/DiscountField'
import { orderApi, FetchError } from '@/lib/api'
import { canUseApplePay, startApplePay } from '@/lib/applePay'
import { useOrderPrice, type OrderPrice } from '@/hooks/use-order-price'
import { useBrandProfiles, useShippingEstimate } from '@/hooks/useBrandShipping'
import { useProductMaterials } from '@/hooks/use-product-materials'
import { draftOrder } from '@/lib/orderRequest'
import { currentPreview } from '@/lib/upsellOffer'
import { useAppliedOffer } from '@/hooks/use-applied-offer'
import type { AddressSelection } from '@/lib/address'
import { rememberChargedCheckout, rememberPendingCheckout } from '@/lib/paymentOutcome'
import { orderErrorMessage } from '@/lib/orderErrorMessage'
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

const ADDRESS_REQUIRED_ERROR = 'Bitte wähle eine Lieferadresse oder bestätige die Adresse, die du eingegeben hast.'

/** The code is checked by pricing the order with it. */
function couponMessageFor(code: string, price: OrderPrice): CouponMessage | null {
  if (!code) return null
  switch (price.kind) {
    case 'none': return { type: 'info', text: 'Wird bei der Bestellung geprüft.' }
    case 'loading': return { type: 'info', text: 'Wird geprüft…' }
    case 'failed': return { type: 'info', text: 'Gutscheincode konnte nicht geprüft werden.' }
    case 'final': {
      if (price.refusedCode) return { type: 'info', text: 'Dieser Gutscheincode ist ungültig oder abgelaufen.' }
      const discount = price.preview.discountAmount
      return discount
        ? { type: 'success', text: `✓ Rabatt angewendet (−${formatEuro(discount)})` }
        : { type: 'info', text: 'Für diesen Code gilt kein Rabatt.' }
    }
    default: {
      const _exhaustive: never = price
      return _exhaustive
    }
  }
}

export default function CheckoutPage() {
  const { cartItems, itemCount, totalPrice } = useCart()
  const { isAuthenticated, isLoading: authLoading, user } = useAuth()

  // Client-side estimate — shown instantly, before a shipping address exists to price against.
  // Superseded by the live `preview` below the moment the backend can actually answer.
  const { total: shippingCost } = useShippingEstimate(cartItems)
  const brandProfiles = useBrandProfiles(cartItems)
  const materials = useProductMaterials(cartItems.map((item) => item.productId))

  const [addressSelection, setAddressSelection] = useState<AddressSelection | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Messages belong next to the button that caused them; on a phone the two are a screen apart.
  const [usedExpress, setUsedExpress] = useState(false)
  const [promoCode, setPromoCode] = useState('')
  const [couponInput, setCouponInput] = useState('')
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [summaryOpen, setSummaryOpen] = useState(false)
  const [topSummaryOpen, setTopSummaryOpen] = useState(false)
  // An order was tried before price and delivery time were known: say what it waits for.
  const [triedToOrder, setTriedToOrder] = useState(false)
  const [applePayAvailable, setApplePayAvailable] = useState(false)
  // The card may have been charged: shown next to a link to the orders, never with "try again".
  // Nothing here clears it: until the page is opened anew, a second order could charge them twice.
  const [paymentUnclear, setPaymentUnclear] = useState<string | null>(null)
  const locked = loading || paymentUnclear !== null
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
  const draft = draftOrder({
    isAuthenticated, items: cartItems, address: addressSelection, discountCode: promoCode, upsellOfferId,
  })
  const { price: orderPrice, preview: latestPreview, retry: retryPrice } = useOrderPrice(
    draft.kind === 'ready' ? draft.request : null,
  )
  const preview = currentPreview(latestPreview, upsellOfferId)
  const couponMessage = couponMessageFor(promoCode, orderPrice)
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
    if (orderPrice.kind !== 'final' || orderPrice.request.upsellOfferId == null || !orderPrice.preview.upsellError) return
    // The figures exclude the discount. Dropping the offer prices the order again without it.
    rejectOffer(orderPrice.preview.upsellError)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSummaryOpen(true)
  }, [orderPrice, rejectOffer])

  // Only the final price: an older preview may be for another quantity.
  const finalLines = orderPrice.kind === 'final' ? orderPrice.preview.items : []
  const displaySubtotal = preview?.subtotal ?? totalPrice
  const displayShippingTotal = preview?.shippingTotal ?? shippingCost
  const displayDiscount = preview?.discountAmount ?? 0
  const offerDiscount = preview?.upsellDiscountAmount ?? 0
  // No discount is estimated client-side: only a preview can discount an order.
  const displayTotal = preview?.total ?? totalPrice + shippingCost

  const profiles = Object.values(brandProfiles.byBrand)
  // Without an address the cart's own figures are the total, once every shipping cost is known. Ordering
  // still needs the backend's price.
  const knownTotal =
    orderPrice.kind === 'final' ? orderPrice.preview.total
    : orderPrice.kind === 'none' && profiles.every((profile) => profile.kind === 'loaded') ? displayTotal
    : null
  const totalText = knownTotal === null ? '…' : formatEuro(knownTotal)
  const orderBlocker: OrderBlocker | null =
    // First, because only the price knows when an item is no longer sold. That can fail the delivery time too.
    orderPrice.kind === 'failed' ? { kind: 'price-failed', reason: orderErrorMessage(orderPrice.error, cartItems) }
    : profiles.some((profile) => profile.kind === 'failed') ? { kind: 'delivery-failed' }
    : profiles.some((profile) => profile.kind === 'loading') ? { kind: 'delivery-loading' }
    : orderPrice.kind === 'loading' ? { kind: 'price-loading' }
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
  }

  // Fires on the submit buttons' own click, ahead of the form's submit: a guest gets the sign-in
  // modal first, regardless of what is filled in.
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
    setLoading(true)
  }

  function unlock() {
    paying.current = false
    setLoading(false)
  }

  /** The order as it was priced and shown, for every way to pay. Says why when it is not ready. */
  function readyOrder(): Extract<OrderPrice, { kind: 'final' }> | null {
    if (paying.current || paymentUnclear !== null) return null
    switch (draft.kind) {
      case 'ready': break
      case 'empty': return null
      case 'sign-in':
        setAuthModalOpen(true)
        return null
      case 'address':
        setError(ADDRESS_REQUIRED_ERROR)
        addressSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        setOpenAddressFormSignal((s) => s + 1)
        return null
      case 'listing':
        setError(`"${draft.itemName}" kann nicht bestellt werden — bitte entferne es und füge es erneut hinzu.`)
        return null
      default: {
        const _exhaustive: never = draft
        return _exhaustive
      }
    }
    // The customer must have seen the true delivery time and the final total. OrderBlockerNotice names
    // what is missing; a click tries again what had failed.
    if (orderBlocker || orderPrice.kind !== 'final') {
      setError(null)
      setTriedToOrder(true)
      brandProfiles.retry()
      if (orderPrice.kind === 'failed') retryPrice()
      return null
    }
    setTriedToOrder(false)
    return orderPrice
  }

  function showOrderError(err: unknown) {
    // 422 with an offer: no order was created. Show why, and re-price without the offer.
    if (upsellOfferId != null && err instanceof FetchError && err.status === 422) {
      setError(err.serverMessage ?? err.message)
      removeOffer()
      return
    }
    setError(orderErrorMessage(err, cartItems))
    // Stock, price or code may have changed since the total was shown.
    retryPrice()
  }

  // Without a method the backend opens Mollie's own list: card and the rest.
  async function placeOrder(method?: 'PAYPAL') {
    const priced = readyOrder()
    if (!priced) return
    lock()
    try {
      // Exactly one of savedAddressId / shippingAddress — never both, never neither. See
      // docs/superpowers/specs/2026-08-05-checkout-address-design.md §2.
      const order = await orderApi.create({
        ...priced.request,
        expectedTotal: priced.preview.total,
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
    setUsedExpress(false)
    placeOrder()
  }

  function handlePayPalClick() {
    setUsedExpress(true)
    placeOrder('PAYPAL')
  }

  // No await before startApplePay: Safari only opens the sheet directly from the click.
  function handleApplePayClick() {
    setUsedExpress(true)
    const priced = readyOrder()
    if (!priced) return
    lock()
    startApplePay({
      amount: priced.preview.total,
      currency: priced.preview.currency,
      validateMerchant: (url) => orderApi.applePaySession(url),
      pay: (applePayPaymentToken) =>
        orderApi.create({
          ...priced.request,
          expectedTotal: priced.preview.total,
          paymentMethod: 'APPLE_PAY',
          applePayPaymentToken,
        }),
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

  // Not passed to the submit button's `disabled` attribute — a natively disabled button never
  // fires a click, so it couldn't scroll to the reason. The real gate (and the scroll-to-reason,
  // e.g. to the login) lives in handleSubmit above. The button always looks clickable, even while
  // the visitor still has to log in or pick an address, so nobody is put off pressing it; it only
  // dims while an order is actually being submitted.
  const submitButtonClass =
    'group relative w-full overflow-hidden bg-enunas-purple text-white py-5 transition-colors duration-300 ease-out-expo' +
    (locked ? ' opacity-60 cursor-not-allowed' : ' cursor-pointer hover:bg-enunas-purple-dark')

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
            {formatEuro(finalLines.find(l => String(l.listingId) === item.defaultListingId)?.lineTotal ?? item.price * item.quantity)}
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
          <span>Versand{orderPrice.kind === 'loading' ? ' …' : ''}</span>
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
        <span>{totalText}</span>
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
        // An emptied field removes the code from the order too.
        if (!value.trim()) { setPromoCode('') }
      }}
      onApply={handleApplyCoupon}
      message={couponMessage}
    />
  )

  // Under both summaries while they are closed: what the customer must see before ordering (§ 312j BGB).
  const itemFactsLines = (
    <div className="font-league-spartan text-[11px] leading-relaxed text-enunas-gray-medium">
      {cartItems.map((item) => (
        <ItemFactsLine
          key={item.id}
          name={item.name}
          material={materials.byProduct[item.productId] ?? { kind: 'loading' }}
          shipping={brandProfiles.byBrand[item.brand]}
        />
      ))}
    </div>
  )

  const blockerNotice = orderBlocker && (
    <OrderBlockerNotice
      blocker={orderBlocker}
      tried={triedToOrder}
      onRetryDelivery={brandProfiles.retry}
      onRetryPrice={retryPrice}
    />
  )
  // Shown at every way to order, because it locks them all.
  const unclearNotice = paymentUnclear && (
    <p role="alert" className="font-league-spartan text-xs leading-relaxed text-enunas-error">
      {paymentUnclear}{' '}
      <Link href="/account" className="underline hover:no-underline">Meine Bestellungen</Link>
    </p>
  )
  const errorNotice = error && error !== ADDRESS_REQUIRED_ERROR && (
    <p role="alert" className="font-league-spartan text-xs text-enunas-error">{error}</p>
  )

  // Shown twice: below the form on large screens, below the summary on smaller ones.
  const orderArea = (
    <>
      {orderPrice.kind === 'final' && orderPrice.refusedCode && (
        <p role="status" className="font-league-spartan text-xs text-enunas-error">
          Der Gutscheincode „{orderPrice.refusedCode}“ wurde nicht angenommen. Der Gesamtpreis ist ohne Rabatt.
        </p>
      )}
      {blockerNotice}
      {unclearNotice}
      {!usedExpress && errorNotice}
      <button
        type="submit"
        form="checkout-form"
        onClick={handleSubmitClick}
        disabled={locked}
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
      <OrderTerms />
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
                  {totalText}
                </span>
              </button>
              {!topSummaryOpen && <div className="pb-3">{itemFactsLines}</div>}
              {topSummaryOpen && (
                <div id="order-summary-top" className="pt-4 pb-3 animate-fade-in motion-reduce:animate-none">
                  {summaryBreakdown}
                  {discountField(topCouponRef)}
                </div>
              )}
            </div>

            {/* ── Left: form ──────────────────────────────── */}
            <form id="checkout-form" onSubmit={handleSubmit} className="lg:col-span-3 flex flex-col gap-10">

              <ExpressCheckout
                applePayAvailable={applePayAvailable}
                disabled={locked}
                onApplePay={handleApplePayClick}
                onPayPal={handlePayPalClick}
                feedback={<>{unclearNotice}{usedExpress && <>{blockerNotice}{errorNotice}</>}</>}
              />

              {/* Contact: the backend writes to the account's address, so it is shown and not asked for. */}
              {user?.email && (
                <section>
                  <h2 className="font-league-spartan text-xs uppercase tracking-[0.15em] text-enunas-gray-medium mb-4">
                    Kontakt
                  </h2>
                  <p className="w-full border border-enunas-gray-light bg-white px-4 py-3 font-league-spartan text-sm text-enunas-black break-all">{user.email}</p>
                </section>
              )}

              {/* Shipping address */}
              <section ref={addressSectionRef} aria-labelledby="address-heading" className="scroll-mt-20">
                <h2 id="address-heading" className="font-league-spartan text-xs uppercase tracking-[0.15em] text-enunas-gray-medium mb-4">
                  Lieferadresse
                </h2>
                {error === ADDRESS_REQUIRED_ERROR && (
                  <p role="alert" className="mb-4 font-league-spartan text-xs text-enunas-error">{error}</p>
                )}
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

              {/* Submit — hidden here on mobile/tablet; a duplicate below the order summary
                  (same form via the `form` attribute) takes over there instead, so the summary
                  a visitor is actually paying attention to comes before the button that commits
                  to it. Desktop keeps it right where the form naturally ends. */}
              <div className="hidden lg:block space-y-3">
                {orderArea}
              </div>
            </form>

            {/* ── Right: order summary ──────────────────────
                Accordion (closed at the start, toggle button) is phone-only (<md). From md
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
                  <div className="md:hidden space-y-3">
                  <button
                    type="button"
                    onClick={() => setSummaryOpen(true)}
                    aria-expanded={false}
                    className="w-full flex items-center justify-between gap-4"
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
                        {totalText}
                      </span>
                      <svg
                        width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"
                        className="text-enunas-gray-medium"
                      >
                        <path d="M6 9l6 6 6-6" />
                      </svg>
                    </span>
                  </button>
                  {itemFactsLines}
                  </div>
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
