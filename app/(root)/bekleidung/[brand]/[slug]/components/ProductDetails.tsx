'use client'

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { trackProductView } from '@/lib/analyticsEvents'
import ImageGallery from './ImageGallery'
import BrandLink from './BrandLink'
import GenderBadge, { GENDER_LABELS } from './GenderBadge'
import InspirationStory from './InspirationStory'
import ColorSelector from './ColorSelector'
import SizeSelector from './SizeSelector'
import CatalogueTags from './CatalogueTags'
import SizeGuideRow from './SizeGuideRow'
import ProductSafetyRow from './ProductSafetyRow'
import { safetyRowContent, hasSafetyDetails } from '@/lib/productSafety'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import PflegeAccordionContent from './PflegeAccordionContent'
import StickyAddToCart from './StickyAddToCart'
import { onlySize } from '@/lib/onlySize'
import SizeSheet from '@/components/SizeSheet'
import { useBrandShipping } from '@/hooks/useBrandShipping'
import { shippingLines } from '@/lib/shippingNote'
import InfoHint from '@/components/InfoHint'
import { deliveryDate, formatDeliveryDate } from '@/lib/deliveryDate'
import { SERVICE_FACTS } from '@/app/constants'
import { isSizeUnavailable } from '@/lib/sizeAvailability'
import { garmentKind } from '@/lib/fitFinder'
import { usePdpSnap } from '@/hooks/use-pdp-snap'
import ComingSoonCountdown from '@/components/ComingSoonCountdown'
import { formatReleaseDate, previewReleaseMs } from '@/lib/preview'
import Link from 'next/link'
import { X } from 'lucide-react'
import { Product, findVariant, sortedSizes, uniqueColors } from '../types/product'
import type { Color } from '@/lib/color'
import { useCart } from '@/app/context/CartContext'
import { useAuth } from '@/app/context/AuthContext'
import { useWishlist, type WishlistItem } from '@/app/context/WishlistContext'
import { productApi } from '@/lib/api'
import { listingPriceView } from '@/lib/pricing'
import { effectiveReturnPeriodDays } from '@/lib/returnPolicy'
import { colourwayCoverImage, colourwayGallery } from '@/lib/colourwayImage'
import WarrantyNotice from '@/components/legal/WarrantyNotice'
import { collectionAbovePrice } from '@/lib/collectionLine'
import { colourHref, withColourFirst } from '@/lib/product'
import type { ApiListing } from '@/types/api'

const NOTES = {
  preview: {
    title: 'Gefällt dir, was du siehst?',
    text: 'Uns auch. Aber sachte — der Drop ist noch nicht live. Warte, bis der Countdown durch ist, dann kannst du zuschlagen. Versprochen.',
    button: 'Na gut, ich warte',
  },
  price: {
    title: 'Der Preis wird bald angezeigt.',
    text: 'Noch halten wir ihn geheim. Sobald der Drop live ist, siehst du ihn hier.',
    button: 'Na gut, ich warte',
  },
  soldOut: {
    title: 'Ich weiß, dir gefällt, was du siehst …',
    text: 'Aber du warst leider zu langsam. Vielleicht kommt es doch noch zurück.',
    button: 'Na gut, ich hoffe weiter',
  },
}

interface ProductDetailsProps {
  product: Product
  price: number
  /** Pre-discount price from the product response. Non-null is itself the "on sale" signal. */
  originalPrice?: number | null
  currency: string
  /** False when the product has no active listing — `price` is then a meaningless 0. */
  available: boolean
  brandSlug: string
  productSlug: string
  colorHexMap: Record<string, string>
  /** Backend product ID — used to fetch listings client-side. */
  productId: string
  /** True when the product is not yet released — PDP shows the "Coming Soon" state. */
  preview: boolean
  /** Colour name to start on (from a per-colour card's `?color=`); unknown names are ignored. */
  initialColor?: string
}

export default function ProductDetails({
  product,
  price,
  originalPrice,
  currency,
  available,
  brandSlug,
  productSlug,
  colorHexMap,
  productId,
  preview,
  initialColor,
}: ProductDetailsProps) {
  useEffect(() => {
    trackProductView({ productId: String(product.id), brand: product.brandName, price })
    // once per product, not on every price change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.id])

  const colorList = useMemo(() => uniqueColors(product.variants), [product.variants])
  const colorsForSelector: Color[] = useMemo(
    () => colorList.map((name, i) => ({ id: String(i), name, hex: colorHexMap[name] ?? '#999999' })),
    [colorList, colorHexMap]
  )

  const [selectedColor, setSelectedColor] = useState<Color | null>(
    colorsForSelector.find(c => c.name.toLowerCase() === initialColor?.toLowerCase()) ?? colorsForSelector[0] ?? null,
  )
  // With one size there is nothing to choose.
  const singleSize = onlySize(product.variants)
  const [selectedSize, setSelectedSize] = useState<string | null>(singleSize)
  const [showSizeModal, setShowSizeModal] = useState(false)
  // What can't be bought — not released yet, or sold out — stays clickable and opens a note
  // (preview CTA, blurred price, sold-out CTA) instead of doing nothing.
  const [note, setNote] = useState<keyof typeof NOTES | null>(null)
  const [openAccordion, setOpenAccordion] = useState<string | null>('details')
  const [justSaved, setJustSaved] = useState(false)
  const [shareCopied, setShareCopied] = useState(false)

  // The product arrives as preview; once the backend flips it (checked on focus/visibility after
  // the release instant) we refetch and drop the preview UI in place — no navigation. Spec §6.
  const [livePreview, setLivePreview] = useState(preview)
  const [livePrice, setLivePrice] = useState<number>(price)
  const [liveOriginalPrice, setLiveOriginalPrice] = useState<number | null>(originalPrice ?? null)
  const [liveAvailable, setLiveAvailable] = useState<boolean>(available)

  // Graceful entrance for the coming-soon price block: it starts blurred + faded and settles
  // in on mount. Reduced-motion users get it fully revealed immediately, no transition.
  const [revealed, setRevealed] = useState(false)
  useEffect(() => {
    if (!livePreview) return
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      // Reduced-motion: reveal immediately, no entrance transition.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRevealed(true)
      return
    }
    const id = requestAnimationFrame(() => setRevealed(true))
    return () => cancelAnimationFrame(id)
  }, [livePreview])

  // Listings tell us availability AND the price of the specific variant once one is picked.
  // The pairing hazard is only in AGGREGATING across listings — the cheapest current price and
  // the cheapest list price can come from different rows and produce a nonsense pair. Within a
  // single listing there is no ambiguity: price and discountPrice are the same row. So the
  // selected variant's own listing prices it, and the product-level price/originalPrice pair
  // (the backend's cheapest sellable listing, i.e. the "ab" figure) covers everything else.
  const [listings, setListings] = useState<ApiListing[]>([])
  const [listingsLoading, setListingsLoading] = useState(false)
  const [listingsFailed, setListingsFailed] = useState(false)

  const { isAuthenticated } = useAuth()
  const ctaRef = useRef<HTMLButtonElement>(null)
  const breadcrumbRef = useRef<HTMLElement>(null)
  const { atTop, scrollToStop, scrollToTop, showPhoto } = usePdpSnap(breadcrumbRef)
  const { addToCart, openCart } = useCart()
  const { isSaved, toggle: toggleWishlist } = useWishlist()

  useEffect(() => {
    if (!productId || livePreview) return   // preview products have no listings (backend returns [])
    // Re-fetches variant listings when the product id changes or a preview product goes live.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setListingsLoading(true)
    setListingsFailed(false)
    productApi.getListings(productId)
      .then(setListings)
      .catch(() => setListingsFailed(true))
      .finally(() => setListingsLoading(false))
  }, [productId, livePreview])

  // Live transition at release time: once we're past the UTC release instant, re-check the
  // backend on focus / visibility change. When it reports the product live, swap the preview UI
  // for the buyable one in place. No polling — only focus/visibilitychange + one mount check.
  const check = useCallback(async () => {
    if (!livePreview || !product.releaseDate) return
    if (Date.now() < previewReleaseMs(product.releaseDate)) return
    try {
      const fresh = await productApi.getBySlug(productSlug)
      if (!fresh.preview) {
        setLivePreview(false)
        setLivePrice(fresh.price)
        setLiveOriginalPrice(fresh.originalPrice ?? null)
        setLiveAvailable(fresh.available)
      }
    } catch {
      /* transient — try again on the next focus */
    }
  }, [livePreview, product.releaseDate, productSlug])

  useEffect(() => {
    if (!livePreview || !product.releaseDate) return

    const onVisible = () => { if (document.visibilityState === 'visible') check() }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', check)
    // Async backend re-check; any setState runs later in a promise callback, not synchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    check() // in case the tab was already past the release when mounted
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', check)
    }
  }, [livePreview, product.releaseDate, check])

  // Real ProductColor id for the selected swatch — the join key for colourway-specific images.
  const selectedColorId = useMemo(
    () => product.variants.find(v => v.color === selectedColor?.name)?.colorId ?? null,
    [product.variants, selectedColor],
  )

  // Gallery images for the current swatch — see colourwayGallery.
  const galleryImages = useMemo(
    () => colourwayGallery(product.imageObjects, selectedColorId, product.images),
    [product.imageObjects, product.images, selectedColorId],
  )

  const selectedVariant = findVariant(product.variants, selectedColor?.name ?? null, selectedSize)
  // SKU shown as soon as a color is selected — not size-dependent
  const colorVariant = useMemo(
    () => product.variants.find(v => v.color === selectedColor?.name),
    [product.variants, selectedColor]
  )
  // Sold out for the chosen colour: every one of its sizes is at zero. The product stays on the
  // page with all those sizes crossed out; only buying it is switched off.
  const colourVariants = product.variants.filter(v => v.color === selectedColor?.name)
  const colourSoldOut = colourVariants.length > 0 && colourVariants.every(v => v.stockQuantity === 0)
  const isOutOfStock = colourSoldOut || !!(selectedVariant && selectedVariant.stockQuantity === 0)

  // Find the listing that matches the currently selected color + size.
  // Each listing maps to exactly one variant (variantColor + variantSize).
  const activeListing = useMemo<ApiListing | null>(() => {
    if (!selectedColor || !selectedSize) return null
    return listings.find(
      l => l.variantColor === selectedColor.name && l.variantSize === selectedSize
    ) ?? null
  }, [listings, selectedColor, selectedSize])

  // If authenticated and listings loaded but no listing found for this variant → unavailable.
  const variantUnavailable =
    isAuthenticated &&
    !listingsLoading &&
    !listingsFailed &&
    selectedSize !== null &&
    activeListing === null

  const priceView = useMemo(() => {
    // A variant is chosen: price it from its own listing row (see listingPriceView).
    if (activeListing) return listingPriceView(activeListing)
    // Otherwise the product-level pair, which the backend derives from the cheapest sellable
    // listing — the "ab €X" figure.
    return { current: livePrice, original: liveOriginalPrice }
  }, [activeListing, livePrice, liveOriginalPrice])

  const money = useMemo(
    () => new Intl.NumberFormat('de-DE', { style: 'currency', currency }),
    [currency],
  )

  // While preview is live the product is never buyable; after an in-place flip we trust the
  // freshly-fetched availability, not the stale server prop (which was false at preview render).
  const effectiveAvailable = livePreview ? false : liveAvailable

  // Never render a null-priced product as 0,00 €.
  const formattedPrice = effectiveAvailable ? money.format(priceView.current) : 'Preis nicht verfügbar'
  const formattedOriginalPrice =
    effectiveAvailable && priceView.original != null ? money.format(priceView.original) : null
  // Percentage is presentation only — the sale itself is decided by `originalPrice != null`,
  // never by comparing the two numbers.
  const discountPct =
    priceView.original != null && priceView.original > 0
      ? Math.round((1 - priceView.current / priceView.original) * 100)
      : 0
  const hasDiscount = formattedOriginalPrice != null
  const brandShipping = useBrandShipping([product.brandName])[product.brandName]
  const shipping = shippingLines(brandShipping, priceView.current)
  // The "i" is raised behind the amount (or behind "Versandkosten" when there is none yet).
  const arrivalShipping = shipping.atArrival?.match(/^(.*?(?:€|Versandkosten))(.*)$/)
  const priceNote = ['inkl. MwSt.', shipping.atPrice].filter(Boolean).join(', ')
  const sellerLine = `Verkauf durch Enunas · Versand durch ${product.brandName}`
  const collectionLine = collectionAbovePrice(product.collectionName, product.inspirationStory)

  // Reset size when color changes if selected size no longer available for new color
  const handleColorSelect = (color: Color) => {
    if (color.id !== selectedColor?.id) showPhoto()
    setSelectedColor(color)
    if (selectedSize && !singleSize) {
      const v = findVariant(product.variants, color.name, selectedSize)
      if (!v || v.stockQuantity === 0) setSelectedSize(null)
    }
  }

  const buildCartItem = (size: string) => {
    const listing = listings.find(
      l => l.variantColor === selectedColor?.name && l.variantSize === size
    )
    // Resolved for the size being added, not the currently selected one — the size modal can
    // add a size other than selectedSize. The cart reducer refuses a zero-stock line.
    const variant = findVariant(product.variants, selectedColor?.name ?? null, size)
    return {
      productId: String(product.id),
      name: product.name,
      brand: product.brandName,
      price: livePrice,
      currency,
      size,
      color: selectedColor ? { id: selectedColor.id, name: selectedColor.name, hex: selectedColor.hex } : undefined,
      image: colourwayCoverImage(product.imageObjects, selectedColorId, galleryImages[0] ?? product.images[0] ?? ''),
      defaultListingId: listing?.id ? String(listing.id) : undefined,
      stockQuantity: variant?.stockQuantity,
      productPath: `/bekleidung/${brandSlug}/${productSlug}`,
    }
  }

  const handleAddToCart = (size: string) => {
    if (!effectiveAvailable) return
    addToCart(buildCartItem(size))
    openCart()
  }

  const handleCta = () => {
    if (livePreview) { setNote('preview'); return }
    if (showsSoldOut) { setNote('soldOut'); return }
    if (!effectiveAvailable || isOutOfStock || variantUnavailable) return
    if (!selectedSize) { setShowSizeModal(true); return }
    handleAddToCart(selectedSize)
  }

  // Same id + heart used on product cards (PopularProductCard.tsx) — saving here or there is
  // the same wishlist entry either way.
  const saved = isSaved(String(product.id))

  const handleToggleSaved = () => {
    const wasSaved = saved
    const item: WishlistItem = {
      id: String(product.id),
      imgURL: colourwayCoverImage(product.imageObjects, selectedColorId, galleryImages[0] ?? product.images[0] ?? ''),
      brandName: product.brandName,
      productName: product.name,
      price: livePreview ? null : formattedPrice,
      originalPrice: formattedOriginalPrice,
      // Keep the colour whose photo is saved, so the favourite reopens the PDP on it.
      href: colourHref(`/bekleidung/${brandSlug}/${productSlug}`, selectedColor?.name),
      colours: withColourFirst(colorsForSelector, selectedColor?.name),
      createdAt: product.createdAt,
      sizes: [...new Set(product.variants.filter(v => v.stockQuantity > 0).map(v => v.size))],
      catalogue: product.catalogueCategory ?? undefined,
      preview: livePreview,
      releaseDate: product.releaseDate ?? null,
    }
    toggleWishlist(item)
    if (!wasSaved) {
      setJustSaved(true)
      window.setTimeout(() => setJustSaved(false), 500)
    }
  }

  // Native share sheet where available (mostly mobile — see ImageGallery's `lg:hidden` on this
  // button); falls back to copying the link, same "copied" acknowledgment pattern as copySku.
  const handleShare = async () => {
    const url = typeof window !== 'undefined' ? window.location.href : ''
    const shareData = { title: product.name, text: `${product.brandName} — ${product.name}`, url }
    if (typeof navigator !== 'undefined' && navigator.share) {
      try { await navigator.share(shareData) } catch { /* user cancelled the share sheet */ }
      return
    }
    try {
      await navigator.clipboard.writeText(url)
      setShareCopied(true)
      setTimeout(() => setShareCopied(false), 1600)
    } catch { /* noop */ }
  }

  const safetyContent = safetyRowContent(product.productSafety ?? null, selectedVariant?.sku ?? null)
  const toggleAccordion = (key: string) => setOpenAccordion(prev => (prev === key ? null : key))

  // A preview CTA is never "disabled" — it stays clickable and opens the countdown note — but it
  // is visually muted so it never reads as a live "add to cart" button.
  // The "Ausverkauft" CTA works the same way. An unavailable product says so instead (see
  // ctaLabel) and stays disabled.
  const showsSoldOut = !livePreview && effectiveAvailable && isOutOfStock
  const ctaDisabled = !livePreview && !showsSoldOut && (!effectiveAvailable || isOutOfStock || variantUnavailable)
  const ctaMuted = livePreview || showsSoldOut
  const ctaLabel = livePreview
    ? 'Coming Soon'
    : !effectiveAvailable
    ? 'Derzeit nicht verfügbar'
    : isOutOfStock
    ? 'Ausverkauft'
    : variantUnavailable
    ? 'Derzeit nicht verfügbar'
    : selectedSize
    ? 'Zum Warenkorb hinzufügen'
    : 'Größe wählen'

  return (
    <>
      {/* ── PDP grid — full-bleed so gallery touches the left edge ── */}
      {/* Not a grid on phones: a grid cell would end the gallery's sticky range at the photo. */}
      <div className="md:grid md:grid-cols-2">

          {/* LEFT — Gallery + Breadcrumb */}
          <div className="max-md:contents">
            {/* Phones: the photo stays put under the header while everything after it slides over
                it as one block. */}
            <div className="max-md:sticky max-md:top-[54px] max-md:z-0">
              <ImageGallery
                key={selectedColorId ?? 'all'}
                images={galleryImages}
                video={product.video}
                productName={product.name}
                saved={saved}
                onToggleSaved={handleToggleSaved}
                justSaved={justSaved}
                onShare={handleShare}
                shareCopied={shareCopied}
                onBackToPhotos={atTop ? undefined : scrollToTop}
              />
            </div>
            {/* Phones: buy row on the first screen, with the swipe cue on the photo's edge. */}
            {/* Its white fades out with the row, and then lets taps through to the photo. */}
            <div className={`relative z-10 md:hidden transition-colors duration-300 ease-out-expo ${atTop ? 'bg-white' : 'bg-transparent pointer-events-none'}`}>
              <button
                type="button"
                onClick={scrollToStop}
                aria-label="Weiter zu den Produktdetails"
                className="scroll-cue absolute left-1/2 -top-[33px]"
                data-show={atTop}
              >
                {/* The chevron of the "Produktdetails" rows. */}
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M3 6l5 5 5-5" />
                </svg>
              </button>
              <StickyAddToCart
                inline
                dismissed={!atTop}
                productName={product.name}
                formattedPrice={livePreview && product.releaseDate ? `Kommt am ${formatReleaseDate(product.releaseDate)}` : formattedPrice}
                onSale={!livePreview && hasDiscount}
                originalPrice={formattedOriginalPrice}
                selectedSize={livePreview ? null : selectedSize}
                ctaLabel={ctaLabel}
                isOutOfStock={ctaDisabled}
                ctaMuted={ctaMuted}
                onCta={handleCta}
                watchRef={ctaRef}
              />
            </div>
            <nav ref={breadcrumbRef} className="px-6 sm:px-8 py-4 sm:py-[22px] max-md:relative max-md:z-10 max-md:bg-white">
              <ol
                className="flex items-center flex-wrap gap-x-2.5 gap-y-1 sm:gap-x-3 text-enunas-gray-medium"
                style={{ fontFamily: 'var(--font-league-spartan)', fontSize: '13px', letterSpacing: '0.02em' }}
              >
                <li className="hidden sm:block"><Link href="/" className="hover:text-enunas-black transition-colors duration-200">Home</Link></li>
                <li className="flex items-center gap-x-2.5 sm:gap-x-3">
                  <span className="hidden sm:inline text-enunas-gray-light">/</span>
                  <Link href="/bekleidung" className="hover:text-enunas-black transition-colors duration-200">Bekleidung</Link>
                </li>
                <li className="flex items-center gap-x-2.5 sm:gap-x-3">
                  <span className="text-enunas-gray-light">/</span>
                  <Link href={`/marken/${brandSlug}`} className="hover:text-enunas-black transition-colors duration-200">{product.brandName}</Link>
                </li>
                <li className="hidden sm:flex items-center gap-x-2.5 sm:gap-x-3">
                  <span className="text-enunas-gray-light">/</span>
                  <span className="text-enunas-black font-medium">{product.name}</span>
                </li>
              </ol>
            </nav>
          </div>

          {/* RIGHT — Details */}
          <div className="flex flex-col items-center text-center px-6 pt-4 pb-16 sm:px-12 md:px-10 lg:px-14 md:pt-14 md:pb-20 max-md:relative max-md:z-10 max-md:bg-white">
            {/* 1. Brand + Gender */}
            <div className="flex items-center gap-3.5 mb-3.5">
              <BrandLink brand={product.brandName} />
              <GenderBadge gender={product.gender} />
            </div>

            {/* 2. Product name */}
            <h1
              className="text-enunas-black mb-8 text-[28px] md:text-[38px]"
              style={{ fontFamily: 'var(--font-Cormorant-Garamond)', fontWeight: 300, lineHeight: 1.1 }}
            >
              {product.name}
            </h1>

            {/* 3. Collection line — gives way to an inspiration story */}
            {collectionLine && (
              <p
                className="text-enunas-gray-medium mb-5"
                style={{ fontFamily: 'var(--font-Cormorant-Garamond)', fontSize: '15px', fontStyle: 'italic' }}
              >
                {collectionLine}
              </p>
            )}

            {/* 4. Inspiration story */}
            <InspirationStory text={product.inspirationStory} />

            {/* 5. Price */}
            {livePreview ? (
              <div
                className="flex flex-col items-center gap-3 mb-10"
                style={{
                  transition:
                    'opacity 500ms var(--ease-out-expo), filter 500ms var(--ease-out-expo), transform 500ms var(--ease-out-expo)',
                  opacity: revealed ? 1 : 0,
                  filter: revealed ? 'blur(0px)' : 'blur(8px)',
                  transform: revealed ? 'translateY(0)' : 'translateY(6px)',
                }}
              >
                {/* Blurred placeholder — the real price is withheld by the backend until release. */}
                <button
                  type="button"
                  onClick={() => setNote('price')}
                  aria-haspopup="dialog"
                  aria-label="Wann wird der Preis angezeigt?"
                  className="flex items-baseline gap-3 cursor-pointer transition-opacity duration-300 ease-out-expo hover:opacity-70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-enunas-purple"
                >
                  <span
                    aria-hidden="true"
                    className="text-enunas-black text-[16px] md:text-[21px]"
                    style={{
                      fontFamily: 'var(--font-league-spartan)',
                      fontWeight: 300,
                      filter: 'blur(5px)',
                      userSelect: 'none',
                    }}
                  >
                    € 000,00
                  </span>
                  <span
                    className="text-enunas-gray-medium"
                    style={{ fontFamily: 'var(--font-league-spartan)', fontSize: '12px', letterSpacing: '0.02em' }}
                  >
                    inkl. MwSt.
                  </span>
                </button>
                <span className="sr-only">Der Preis wird zum Release bekannt gegeben.</span>

                {product.releaseDate && (
                  <>
                    <span
                      className="text-enunas-gray-medium"
                      style={{ fontFamily: 'var(--font-Cormorant-Garamond)', fontSize: '15px', fontStyle: 'italic' }}
                    >
                      Kommt am {formatReleaseDate(product.releaseDate)}
                    </span>
                    <ComingSoonCountdown
                      releaseDate={product.releaseDate}
                      variant="pdp"
                      onElapsed={check}
                    />
                  </>
                )}
              </div>
            ) : hasDiscount ? (
              <div role="group" aria-label="Reduzierter Preis" className="flex flex-col items-center gap-2 mb-6 md:mb-10 font-league-spartan">
                <div className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-2">
                  <span className="text-[16px] md:text-[21px] font-light leading-none text-[#B3261E]">{formattedPrice}</span>
                  <s
                    className="text-[12px] font-light leading-none text-[#8A8780]"
                    style={{ textDecorationThickness: '1px' }}
                  >
                    {formattedOriginalPrice}
                  </s>
                  {discountPct > 0 && (
                    <span className="rounded-[2px] bg-[#FBEDEC] px-1.5 py-0.5 text-[10px] font-semibold tracking-[0.06em] text-[#B3261E]">
                      −{discountPct} %
                    </span>
                  )}
                </div>
                <span className="text-center text-[12px] text-enunas-gray-medium">{priceNote}</span>
                <span className="text-center text-[11px] text-enunas-gray-medium">Durchgestrichen: niedrigster Preis der letzten 30 Tage</span>
              </div>
            ) : (
              <div className="flex flex-wrap items-baseline justify-center gap-x-2 gap-y-1 mb-6 md:mb-10">
                <span
                  className="text-[16px] md:text-[21px]"
                  style={{ fontFamily: 'var(--font-league-spartan)', fontWeight: 300, color: '#2D2D2D' }}
                >
                  {formattedPrice}
                </span>
                <span
                  className="text-enunas-gray-medium"
                  style={{ fontFamily: 'var(--font-league-spartan)', fontSize: '12px', letterSpacing: '0.02em' }}
                >
                  {priceNote}
                </span>
              </div>
            )}

            {/* 6. Color + SKU */}
            {colorsForSelector.length > 0 && (
              <div className="w-full max-w-[540px] mb-[14px]">
                <ColorSelector
                  colors={colorsForSelector}
                  selectedColor={selectedColor}
                  onColorSelect={handleColorSelect}
                  sku={colorVariant?.sku}
                />
              </div>
            )}

            {/* 7. Size selector (variant-aware) */}
            <SizeSelector
              variants={product.variants}
              selectedColor={selectedColor?.name ?? null}
              selectedSize={selectedSize}
              onSizeSelect={setSelectedSize}
              comingSoon={livePreview}
            />

            {/* 8. Catalogue tags */}
            <CatalogueTags categories={product.catalogueCategory} />

            {/* 9. Size guide row */}
            <SizeGuideRow
              sizes={sortedSizes(product.variants)}
              onSelectSize={setSelectedSize}
              productGender={product.gender}
              kind={product.garmentKind ? (product.garmentKind === 'BOTTOM' ? 'bottom' : 'top') : garmentKind(product.category, product.name)}
              chart={product.sizeChart}
              fit={product.fit}
              offered={sortedSizes(product.variants).map(size => ({
                size,
                unavailable: !effectiveAvailable || showsSoldOut || isSizeUnavailable(findVariant(product.variants, selectedColor?.name ?? null, size), livePreview),
              }))}
              onAddToCart={size => { setSelectedSize(size); handleAddToCart(size) }}
            />

            {/* 10. CTA */}
            {listingsFailed && (
              <p className="text-[12px] text-enunas-error mb-3" style={{ fontFamily: 'var(--font-league-spartan)' }}>
                Verfügbarkeit konnte nicht geladen werden.
              </p>
            )}
            <button
              ref={ctaRef}
              onClick={handleCta}
              disabled={ctaDisabled}
              className="group relative w-full max-w-[540px] overflow-hidden mb-6 disabled:opacity-60 disabled:cursor-not-allowed"
              style={{
                padding: 'clamp(13px, 3.4vw, 22px) 32px',
                background: '#370E4D',
                fontFamily: 'var(--font-Cormorant-Garamond)',
                fontSize: 'clamp(15px, 4vw, 22px)',
                fontWeight: 400,
                letterSpacing: '0.04em',
                border: 'none',
                color: 'white',
                // Unavailable dims like Sold out and Coming Soon do — the inline value would
                // otherwise win over the class-based disabled opacity.
                opacity: ctaMuted || ctaDisabled ? 0.55 : 1,
                cursor: ctaDisabled ? 'not-allowed' : 'pointer',
                transition: 'background-color 300ms, opacity 300ms',
              }}
              onMouseEnter={e => { if (!ctaDisabled && !ctaMuted) e.currentTarget.style.backgroundColor = '#250838' }}
              onMouseLeave={e => { e.currentTarget.style.backgroundColor = '#370E4D' }}
            >
              <span className="absolute left-1/2 -translate-x-1/2 top-[10%] w-full h-[1px] bg-white/70 transition-all duration-500 ease-out group-hover:w-[75%]" />
              <span className="relative z-10">{ctaLabel}</span>
              <span className="absolute left-1/2 -translate-x-1/2 bottom-[10%] w-full h-[1px] bg-white/70 transition-all duration-500 ease-out group-hover:w-[75%]" />
            </button>

            {/* 11. Expected arrival, from the brand's own delivery time */}
            {!livePreview && effectiveAvailable && !showsSoldOut && (
              <p className="w-full max-w-[540px] -mt-2 mb-7 text-center text-[13px] text-enunas-purple font-league-spartan">
                {brandShipping?.deliveryDays ? (
                  <>Voraussichtlich bei dir: <span className="font-semibold">{formatDeliveryDate(deliveryDate(new Date(), brandShipping.deliveryDays))}</span></>
                ) : (
                  <>Lieferzeit in der Regel {SERVICE_FACTS.deliveryDays} Werktage</>
                )}
                {arrivalShipping && <span className="block mt-1 text-[11px] text-enunas-gray-medium">
                    {arrivalShipping[1]}
                    <InfoHint label="Info zum Versand">Jede Marke versendet selbst, daher Versand pro Marke.</InfoHint>
                    {arrivalShipping[2]}
                  </span>}
              </p>
            )}

            {/* 12. Accordions */}
            <div className="w-full max-w-[560px] text-left mt-4">
              <div className="mb-3">
                <WarrantyNotice />
              </div>

              <PdpAccordion
                id="details"
                title="Produktdetails"
                openMaxHeight={2000}
                open={openAccordion === 'details'}
                onToggle={() => toggleAccordion('details')}
              >
                {product.description && (
                  <p style={{ fontFamily: 'var(--font-Cormorant-Garamond)', fontSize: '16px', lineHeight: 1.7, color: '#2D2D2D', marginBottom: '16px', whiteSpace: 'pre-line' }}>
                    {product.description}
                  </p>
                )}
                <div>
                  {([
                    { k: 'Produktnummer',  v: selectedVariant?.sku ?? colorVariant?.sku ?? null, highlight: true },
                    { k: 'Farbe',          v: selectedColor?.name ?? null,     highlight: false },
                    { k: 'Material',       v: product.material || null,        highlight: false },
                    { k: 'Geschlecht',     v: product.gender ? GENDER_LABELS[product.gender] : null, highlight: false },
                    // Optional rows sit last and disappear entirely when unset, rather than
                    // showing an em dash. Gewicht is the least useful of the two, so it trails.
                    { k: 'Kollektion',     v: product.collectionName,          highlight: false, optional: true },
                    { k: 'Gewicht',        v: selectedVariant?.weightGrams ? `${selectedVariant.weightGrams} g` : null, highlight: false, optional: true },
                  ] as { k: string; v: string | null | undefined; highlight: boolean; optional?: boolean }[])
                    .filter(({ v, optional }) => !optional || !!v)
                    .map(({ k, v, highlight }) => (
                    <div
                      key={k}
                      className="flex gap-4 py-1.5 border-b border-dashed border-enunas-gray-light last:border-0"
                      style={{ fontFamily: 'monospace', fontSize: '11px', letterSpacing: '0.04em' }}
                    >
                      <span style={{ color: '#6B6B6B', minWidth: '140px' }}>{k}</span>
                      {v ? (
                        <span style={{
                          color: '#0A0A0A',
                          background: highlight ? 'rgba(55,14,77,0.08)' : 'none',
                          padding: highlight ? '1px 6px' : '0',
                          borderRadius: highlight ? '2px' : '0',
                        }}>
                          {v}
                        </span>
                      ) : (
                        <span style={{ color: '#6B6B6B', fontStyle: 'italic' }}>—</span>
                      )}
                    </div>
                  ))}
                </div>
                {!livePreview && (
                  <p className="mt-4 text-[11px] leading-[1.7] text-enunas-gray-medium font-league-spartan">
                    {sellerLine}
                  </p>
                )}
                {safetyContent && hasSafetyDetails(safetyContent) && (
                  <Sheet>
                    <SheetTrigger
                      className="mt-4 text-[12px] text-enunas-purple underline underline-offset-4 cursor-pointer transition-opacity duration-300 ease-out-expo hover:opacity-70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-enunas-purple"
                      style={{ fontFamily: 'var(--font-league-spartan)', letterSpacing: '0.04em' }}
                    >
                      Herstellerangaben anzeigen
                    </SheetTrigger>
                    <SheetContent aria-describedby={undefined} className="bg-white overflow-y-auto px-8 py-10">
                      <SheetTitle
                        className="text-enunas-black"
                        style={{ fontFamily: 'var(--font-Cormorant-Garamond)', fontSize: '24px', fontWeight: 400 }}
                      >
                        Herstellerangaben
                      </SheetTitle>
                      <ProductSafetyRow content={safetyContent} />
                    </SheetContent>
                  </Sheet>
                )}
              </PdpAccordion>

              <PdpAccordion
                id="shipping"
                title="Versand & Rückgabe"
                open={openAccordion === 'shipping'}
                onToggle={() => toggleAccordion('shipping')}
              >
                <p style={{ fontFamily: 'var(--font-Cormorant-Garamond)', fontSize: '16px', lineHeight: 1.7, color: '#2D2D2D' }}>
                  Versand aus {product.originCountry || 'DE'}. {effectiveReturnPeriodDays(product.returnPeriodDays)} Tage Rückgaberecht ab Erhalt der Ware.
                </p>
              </PdpAccordion>

              <PdpAccordion
                id="care"
                title="Pflegehinweise"
                open={openAccordion === 'care'}
                onToggle={() => toggleAccordion('care')}
                isLast
              >
                <PflegeAccordionContent careInstructions={product.careInstructions} />
              </PdpAccordion>

            </div>
          </div>
        </div>

      {/* ── Sticky add-to-cart bar ──────────────────────── */}
      <StickyAddToCart
        productName={product.name}
        formattedPrice={livePreview && product.releaseDate ? `Kommt am ${formatReleaseDate(product.releaseDate)}` : formattedPrice}
        onSale={!livePreview && hasDiscount}
        originalPrice={formattedOriginalPrice}
        selectedSize={livePreview ? null : selectedSize}
        ctaLabel={ctaLabel}
        isOutOfStock={ctaDisabled}
        ctaMuted={ctaMuted}
        onCta={handleCta}
        onNameClick={scrollToTop}
        watchRef={ctaRef}
      />

      {/* ── Size selection sheet ── */}
      <SizeSheet
        buttons
        open={showSizeModal}
        onOpenChange={setShowSizeModal}
        productName={product.name}
        label={colorsForSelector.length > 1 && selectedColor ? selectedColor.name : 'Größe'}
        sizes={sortedSizes(product.variants).map(size => ({
          size,
          unavailable: isSizeUnavailable(findVariant(product.variants, selectedColor?.name ?? null, size), livePreview),
        }))}
        onConfirm={size => {
          setSelectedSize(size)
          setShowSizeModal(false)
          handleAddToCart(size)
        }}
      />

      {/* ── "Not so fast" note — see NOTES ─────────────────── */}
      {note && (
        <div
          className="fixed inset-0 bg-black/40 z-50 flex items-end sm:items-center justify-center animate-fade-in"
          onClick={() => setNote(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="preview-note-title"
            className="bg-white w-full sm:max-w-md relative px-8 py-10 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setNote(null)}
              className="absolute top-4 right-4 p-1 text-enunas-gray-medium hover:text-enunas-black transition-colors duration-200"
              aria-label="Schließen"
            >
              <X className="w-4 h-4" />
            </button>

            <p className="text-3xl mb-4" aria-hidden="true">👀</p>

            <h3
              id="preview-note-title"
              className="text-enunas-black mb-3"
              style={{ fontFamily: 'var(--font-Cormorant-Garamond)', fontSize: '24px', fontWeight: 400 }}
            >
              {NOTES[note].title}
            </h3>

            <p
              className="text-enunas-gray-dark mb-6"
              style={{ fontFamily: 'var(--font-Cormorant-Garamond)', fontSize: '17px', lineHeight: 1.7 }}
            >
              {NOTES[note].text}
            </p>

            {note !== 'soldOut' && product.releaseDate && (
              <div className="flex flex-col items-center gap-3 mb-8">
                <span
                  className="text-enunas-gray-medium"
                  style={{ fontFamily: 'var(--font-Cormorant-Garamond)', fontSize: '14px', fontStyle: 'italic' }}
                >
                  Kommt am {formatReleaseDate(product.releaseDate)}
                </span>
                <ComingSoonCountdown releaseDate={product.releaseDate} variant="pdp" onElapsed={check} />
              </div>
            )}

            <button
              onClick={() => setNote(null)}
              className="group relative w-full overflow-hidden py-[18px] bg-enunas-purple text-white hover:bg-enunas-purple-dark transition-colors duration-300"
              style={{
                fontFamily: 'var(--font-Cormorant-Garamond)',
                fontSize: '18px',
                fontWeight: 400,
                letterSpacing: '0.04em',
              }}
            >
              <span className="absolute left-1/2 -translate-x-1/2 top-[16%] w-full h-[1px] bg-white/70 transition-all duration-500 ease-out group-hover:w-[70%]" />
              <span className="relative z-10">{NOTES[note].button}</span>
              <span className="absolute left-1/2 -translate-x-1/2 bottom-[16%] w-full h-[1px] bg-white/70 transition-all duration-500 ease-out group-hover:w-[70%]" />
            </button>
          </div>
        </div>
      )}
    </>
  )
}

// ── PDP Accordion ─────────────────────────────────────
export function PdpAccordion({
  title, open, onToggle, children, isLast = false, openMaxHeight = 600,
}: {
  id: string
  title: string
  open: boolean
  onToggle: () => void
  children: React.ReactNode
  isLast?: boolean
  openMaxHeight?: number
}) {
  return (
    <div className={`border-t border-enunas-gray-light${isLast ? ' border-b' : ''}`}>
      <button
        onClick={onToggle}
        className="w-full flex justify-between items-center bg-transparent border-none py-[22px] text-enunas-black"
        style={{
          fontFamily: 'var(--font-league-spartan)',
          fontSize: '12px',
          letterSpacing: '0.22em',
          textTransform: 'uppercase',
          cursor: 'pointer',
        }}
      >
        {title}
        <svg
          style={{
            width: '14px',
            height: '14px',
            flexShrink: 0,
            transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 200ms',
          }}
          viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"
        >
          <path d="M3 6l5 5 5-5" />
        </svg>
      </button>
      <div
        style={{
          overflow: 'hidden',
          maxHeight: open ? `${openMaxHeight}px` : '0',
          transition: 'max-height 350ms cubic-bezier(0.19, 1, 0.22, 1)',
        }}
      >
        <div style={{ paddingBottom: '24px' }}>
          {children}
        </div>
      </div>
    </div>
  )
}
